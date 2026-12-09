/**
 * The demo videos' toolkit: Chrome in a window on a virtual 1920×1080 display at 150%, so the
 * app lays out as on a 1280×720 screen and renders sharp at 1080p; ffmpeg films the display. A
 * cursor that moves like a hand, captions and title cards are drawn in the page. Each flow in
 * demos/flows/ is a plain script built from these helpers; demos/record runs them.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

export const APP = process.env.DEMO_APP_URL ?? 'http://localhost:8000';
export const OUT = 'storage/demos';
const VIEWPORT = { width: 1280, height: 720 };
const SCALE = 1.5; // 1280×720 CSS pixels, recorded as 1920×1080
// What the page shows below the app's fixed header, and above the frame's bottom edge
const SEEN = { top: 70, bottom: VIEWPORT.height - 8 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

/** A pointer drawn in the page, following the real mouse, with a ring on each press */
const CURSOR = () => {
  const install = () => {
    if (document.getElementById('demo-cursor')) return;
    const style = document.createElement('style');
    style.textContent = `
      html { scrollbar-width: none } ::-webkit-scrollbar { display: none }
      #demo-cursor { position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none;
        width: 28px; height: 28px; transform: translate(-100px, -100px); transition: none;
        filter: drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
      #demo-cursor.down svg { transform: scale(.86); transform-origin: 3px 3px; }
      .demo-ring { position: fixed; z-index: 2147483646; pointer-events: none; width: 34px; height: 34px;
        margin: -17px 0 0 -17px; border-radius: 50%; border: 3px solid rgba(190, 75, 20, .85);
        animation: demo-ring .5s ease-out forwards; }
      @keyframes demo-ring { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.4); opacity: 0 } }`;
    document.head.append(style);
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    cursor.innerHTML = `<svg width="28" height="28" viewBox="0 0 28 28"><path d="M3 2 L3 22 L8.5 17 L12 25.5 L15.5 24 L12 15.8 L19.5 15.8 Z"
      fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
    document.body.append(cursor);
    const at = window.__demoAt ?? { x: -100, y: -100 };
    cursor.style.transform = `translate(${at.x - 3}px, ${at.y - 2}px)`;
    addEventListener(
      'mousemove',
      (e) => {
        window.__demoAt = { x: e.clientX, y: e.clientY };
        cursor.style.transform = `translate(${e.clientX - 3}px, ${e.clientY - 2}px)`;
      },
      true,
    );
    addEventListener(
      'mousedown',
      (e) => {
        cursor.classList.add('down');
        const ring = document.createElement('div');
        ring.className = 'demo-ring';
        ring.style.left = `${e.clientX}px`;
        ring.style.top = `${e.clientY}px`;
        document.body.append(ring);
        setTimeout(() => ring.remove(), 600);
      },
      true,
    );
    addEventListener('mouseup', () => cursor.classList.remove('down'), true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', install);
  else install();
};

const timed = (Class) => {
  if (!process.env.DEMO_DEBUG) return Class;
  for (const name of Object.getOwnPropertyNames(Class.prototype)) {
    const method = Class.prototype[name];
    if (name === 'constructor' || typeof method !== 'function') continue;
    Class.prototype[name] = async function (...args) {
      const started = Date.now();
      const result = await method.apply(this, args);
      if (this.recording)
        console.log(
          `  ${((Date.now() - this.recording) / 1000).toFixed(1)}s  ${name} took ${Date.now() - started} ms`,
        );
      return result;
    };
  }
  return Class;
};

export class Demo {
  constructor(name) {
    this.name = name;
    this.at = { x: VIEWPORT.width * 0.62, y: VIEWPORT.height * 0.55 };
  }

  /** A browser signed in as the given account, on the given page, not yet recording */
  async open(email, path) {
    // An app window: the page alone, no tabs or address bar, the size of the virtual screen
    this.profile = mkdtempSync(`${tmpdir()}/demo-`);
    // Chrome offers to save no password
    mkdirSync(`${this.profile}/Default`);
    writeFileSync(
      `${this.profile}/Default/Preferences`,
      JSON.stringify({
        credentials_enable_service: false,
        profile: { password_manager_enabled: false },
      }),
    );
    this.context = await chromium.launchPersistentContext(this.profile, {
      headless: false,
      viewport: null,
      locale: 'es-UY',
      args: [
        `--force-device-scale-factor=${SCALE}`,
        `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
        '--window-position=0,0',
        '--app=data:text/html,',
        '--lang=es-UY',
        '--disable-features=Translate',
        '--hide-scrollbars',
      ],
    });
    this.browser = this.context;
    await this.context.addInitScript(CURSOR);
    this.page = this.context.pages()[0] ?? (await this.context.newPage());
    if (email) {
      // Signed in by a request, as the form would, without the form on screen
      await this.page.goto(`${APP}/login`);
      const status = await this.page.evaluate(
        async ({ email, password }) => {
          const token = decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? '');
          const response = await fetch('/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'X-XSRF-TOKEN': token,
            },
          });
          return response.status;
        },
        { email, password: process.env.DEMO_PASSWORD ?? 'password' },
      );
      if (status >= 400) throw new Error(`${email} could not sign in (${status})`);
    }
    await this.page.goto(`${APP}${path}`);
    await this.page.waitForLoadState('networkidle');
    await this.page.mouse.move(this.at.x, this.at.y);
    return this.page;
  }

  /** Recording starts: everything from here is in the video */
  async record() {
    mkdirSync(OUT, { recursive: true });
    this.raw = `${OUT}/${this.name}.raw.mp4`;
    this.camera = spawn(
      'ffmpeg',
      [
        '-y',
        '-loglevel',
        'error',
        '-f',
        'x11grab',
        '-draw_mouse',
        '0',
        '-video_size',
        '1920x1080',
        '-framerate',
        '30',
        '-i',
        `${process.env.DISPLAY}+0,0`,
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '12',
        this.raw,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
    this.filmed = new Promise((resolve) => this.camera.on('exit', resolve));
    await sleep(700);
    // The app's own type, quoted so that it fits in a style attribute
    this.font = (
      await this.page.evaluate(() => getComputedStyle(document.body).fontFamily)
    ).replaceAll('"', "'");
    this.recording = Date.now();
    await sleep(600);
  }

  /** The cursor travels to a point along a gentle curve, easing in and out, in about `ms` */
  async moveTo(x, y, ms = 700) {
    const from = this.at;
    const distance = Math.hypot(x - from.x, y - from.y);
    const bend = Math.min(80, distance * 0.18);
    const control = {
      x: (from.x + x) / 2 - ((y - from.y) / (distance || 1)) * bend,
      y: (from.y + y) / 2 + ((x - from.x) / (distance || 1)) * bend,
    };
    const started = Date.now();
    for (let t = 0; t < 1;) {
      await sleep(14);
      t = Math.min(1, (Date.now() - started) / ms);
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const px = (1 - e) ** 2 * from.x + 2 * (1 - e) * e * control.x + e ** 2 * x;
      const py = (1 - e) ** 2 * from.y + 2 * (1 - e) * e * control.y + e ** 2 * y;
      await this.page.mouse.move(px, py);
    }
    this.at = { x, y };
  }

  /** The page scrolled smoothly until the element is in view, at `block` (start, center, end) if it moves */
  async reveal(locator, block = 'center', ms = 1000) {
    const box = await locator.boundingBox();
    if (box && box.y >= SEEN.top && box.y + box.height <= SEEN.bottom - 80) return;
    await locator.evaluate(
      (el, block) => el.scrollIntoView({ behavior: 'smooth', block }),
      block === 'nearest' ? 'center' : block,
    );
    await sleep(ms);
  }

  /** Where an element's centre is, brought smoothly into view if it is not */
  async centre(locator) {
    await this.reveal(locator, 'nearest');
    const box = await locator.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  async hover(locator, ms) {
    const { x, y } = await this.centre(locator);
    await this.moveTo(x, y, ms);
  }

  async click(locator, ms) {
    await this.hover(locator, ms);
    await sleep(180);
    await this.page.mouse.down();
    await sleep(90);
    await this.page.mouse.up();
    await sleep(350);
  }

  /** Text typed key by key, at a person's pace */
  async type(locator, text) {
    await this.click(locator);
    await locator.pressSequentially(text, { delay: 85 });
    await sleep(300);
  }

  /** An element taken by the hand to where another is, slowly enough to follow */
  async drag(from, to, { ms = 1400, offset = { x: 0, y: 0 } } = {}) {
    let [a, b] = [await from.boundingBox(), await to.boundingBox()];
    const middle = (Math.min(a.y, b.y) + Math.max(a.y + a.height, b.y + b.height)) / 2;
    if (Math.min(a.y, b.y) < SEEN.top || Math.max(a.y + a.height, b.y + b.height) > SEEN.bottom) {
      await this.page.evaluate(
        (by) => window.scrollBy({ top: by, behavior: 'smooth' }),
        middle - (SEEN.top + SEEN.bottom) / 2,
      );
      await sleep(900);
      [a, b] = [await from.boundingBox(), await to.boundingBox()];
    }
    for (const box of [a, b]) {
      if (box.y < SEEN.top || box.y + box.height > SEEN.bottom)
        throw new Error(
          `drag ends must both be on screen (from y ${Math.round(a.y)}, to y ${Math.round(b.y)}, ${Math.round(a.height)} px high)`,
        );
    }
    await this.hover(from, 650);
    await sleep(250);
    await this.page.mouse.down();
    await this.moveTo(this.at.x, this.at.y - 10, 160);
    const target = await to.boundingBox();
    await this.moveTo(this.at.x + offset.x, target.y + target.height / 2 + offset.y, ms);
    await sleep(350);
    await this.page.mouse.up();
    await sleep(600);
  }

  /** The page scrolled smoothly, as a mouse wheel would */
  async scroll(pixels, ms = 900) {
    const steps = Math.max(10, Math.round(ms / 30));
    for (let i = 0; i < steps; i++) {
      await this.page.mouse.wheel(0, pixels / steps);
      await sleep(ms / steps);
    }
    await sleep(250);
  }

  /** The page scrolled smoothly until an element sits at the top of the screen, under the header */
  async scrollTo(locator, ms = 1100) {
    await locator.evaluate((el) => {
      const top = el.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top, behavior: 'smooth' });
    });
    await sleep(ms);
  }

  /** A caption at the bottom of the frame, for `ms`; the flow waits while it is read */
  async caption(text, ms = 2600, { wait = true } = {}) {
    const html = `<div style="position: fixed; left: 50%; bottom: 30px; transform: translateX(-50%); max-width: 82%;
      padding: 14px 26px; border-radius: 16px; background: rgba(20, 20, 24, .86); color: #fff; text-align: center;
      font: 600 27px/1.35 ${this.font}; box-shadow: 0 8px 24px rgba(0,0,0,.25); animation: demo-in .25s ease-out">
      ${text}</div><style>@keyframes demo-in { from { opacity: 0; transform: translate(-50%, 8px) } to { opacity: 1; transform: translate(-50%, 0) } }</style>`;
    await this.overlay(html, ms, wait);
  }

  /** An overlay on screen for `ms`, drawn in the page over everything; the flow either waits for it or goes on */
  async overlay(html, ms, wait = true) {
    const id = `demo-overlay-${Math.random().toString(36).slice(2)}`;
    await this.page.evaluate(
      ({ id, html }) => {
        const layer = document.createElement('div');
        layer.id = id;
        layer.style.cssText =
          'position: fixed; inset: 0; z-index: 2147483640; pointer-events: none';
        layer.innerHTML = html;
        document.documentElement.append(layer);
      },
      { id, html },
    );
    const gone = sleep(ms).then(() =>
      this.page.evaluate((id) => document.getElementById(id)?.remove(), id).catch(() => {}),
    );
    this.pending = [...(this.pending ?? []), gone];
    if (wait) await gone;
  }

  /** A title card over the blurred page, in the app's colours */
  async chapter(title, description, ms = 3200) {
    const html = `<div style="position: fixed; inset: 0; display: grid; place-items: center; backdrop-filter: blur(10px);
      background: rgba(255, 250, 245, .72); animation: demo-fade .35s ease-out">
      <div style="max-width: 760px; padding: 0 40px; text-align: center; font-family: ${this.font}">
        <div style="font: 700 52px/1.15 ${this.font}; color: #1d1b1a; letter-spacing: -.01em">${title}</div>
        ${description ? `<div style="margin-top: 18px; font: 500 26px/1.4 ${this.font}; color: #4a4542">${description}</div>` : ''}
        <div style="margin: 26px auto 0; width: 72px; height: 5px; border-radius: 3px; background: #c2541e"></div>
      </div></div><style>@keyframes demo-fade { from { opacity: 0 } to { opacity: 1 } }</style>`;
    await this.overlay(html, ms);
  }

  pause(ms) {
    return sleep(ms);
  }

  /** Recording ends; the film becomes the MP4 for YouTube (H.264, 1080p, starts playing at once) */
  async done() {
    await Promise.all(this.pending ?? []);
    await sleep(800);
    this.camera.stdin.write('q');
    await this.filmed;
    await this.context.close();
    rmSync(this.profile, { recursive: true, force: true });
    const mp4 = `${OUT}/${this.name}.mp4`;
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      this.raw,
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      mp4,
    ]);
    rmSync(this.raw);
    return mp4;
  }

  /** The browser closed and the camera stopped, the film dropped: after a flow fails */
  async abort() {
    this.camera?.kill('SIGKILL');
    await this.context?.close().catch(() => {});
    if (this.profile) rmSync(this.profile, { recursive: true, force: true });
    if (this.raw) rmSync(this.raw, { force: true });
  }
}

timed(Demo);
