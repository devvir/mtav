/**
 * The demo videos' toolkit: Chrome on a virtual 1920×1080 display, ffmpeg filming it. One window
 * takes the whole screen at 150%, so the app lays out as on a 1280×720 screen and renders sharp
 * at 1080p; or two windows share it, side by side, for two people at once. A cursor that moves
 * like a hand, captions and title cards are drawn in the pages. Each flow in demos/flows/ is a
 * plain script built from these helpers; demos/record runs them.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';

export const APP = process.env.DEMO_APP_URL ?? 'http://localhost:8000';
export const OUT = 'storage/demos';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'password';

// Above two windows side by side, a strip with who each one is (drawn on the film, not in the app)
const STRIP = 54;

/** How long a text takes to read and take in: a moment to notice it, and some per word */
const readingTime = (text) =>
  1600 +
  String(text ?? '')
    .replace(/<[^>]+>/g, '')
    .split(/\s+/)
    .filter(Boolean).length *
    380;

// The most a caption stays up, as a share of its reading time
const LINGER = 1.3;

/**
 * Where a window sits on the screen, and its zoom: the whole screen at 150% (the app as on a
 * 1280×720 laptop), or one half, as on a phone (640×684 each, two people side by side, under
 * the strip that says who each one is)
 */
const LAYOUTS = {
  full: { x: 0, y: 0, width: 1920, height: 1080, scale: 1.5 },
  left: { x: 0, y: STRIP, width: 960, height: 1080 - STRIP, scale: 1.5 },
  right: { x: 960, y: STRIP, width: 960, height: 1080 - STRIP, scale: 1.5 },
};
// What the page shows below the app's fixed header
const HEADER = 70;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

/**
 * PHP run on the app's database (dev's, published on the host): where a flow starts from,
 * whatever the last take left, or what happens off camera. Nothing is broadcast, unless `live`
 * (someone else's doing that the open pages see happen). What it prints comes back
 */
export function artisan(code, { live = false } = {}) {
  return execFileSync('php', ['artisan', 'tinker', '--execute', code], {
    encoding: 'utf8',
    env: {
      ...process.env,
      DB_HOST: process.env.DEMO_DB_HOST ?? '127.0.0.1',
      DB_PORT: process.env.DEMO_DB_PORT ?? '3307',
      BROADCAST_CONNECTION: live ? 'reverb' : 'null',
      REVERB_HOST: process.env.DEMO_REVERB_HOST ?? '127.0.0.1',
      QUEUE_CONNECTION: 'sync',
    },
  }).trim();
}

/** The badge in a corner while the film runs fast */
const badge = (factor) => `<div id="demo-badge" style="position: fixed; top: 14px; left: 14px;
  z-index: 2147483641; pointer-events: none; display: flex; align-items: center; gap: 12px;
  padding: 12px 22px 12px 18px; border-radius: 999px; background: rgba(20, 20, 24, .84); color: #fff;
  font: 800 34px/1 system-ui, sans-serif; box-shadow: 0 8px 24px rgba(0,0,0,.3)">
  <svg width="46" height="30" viewBox="0 0 46 30"><path d="M2 2 L21 15 L2 28 Z M23 2 L42 15 L23 28 Z" fill="#fff"/></svg>×${factor}</div>`;

/** A pointer drawn in the page, following the real mouse, with a ring on each press */
const CURSOR = () => {
  // A title card that was up when the last page left stays up on this one, from its very first
  // paint, until its time is over: a change of page happens behind it
  const kept = JSON.parse(sessionStorage.getItem('demo-kept') ?? 'null');
  if (kept && kept.until > Date.now()) {
    const layer = document.createElement('div');
    layer.dataset.demoKept = '';
    layer.style.cssText = 'position: fixed; inset: 0; z-index: 2147483640; pointer-events: none';
    layer.innerHTML = kept.html.replace(/animation:[^;"]*;?/g, '');
    document.documentElement.append(layer);
    setTimeout(() => layer.remove(), kept.until - Date.now());
  }
  // The fast-forward badge, while the film runs fast
  const fast = sessionStorage.getItem('demo-badge');
  if (fast) {
    const holder = document.createElement('div');
    holder.innerHTML = fast;
    document.documentElement.append(holder.firstElementChild);
  }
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
    // Where the hand was on the page before, so that it does not jump on the next
    const at = JSON.parse(sessionStorage.getItem('demo-at') ?? 'null') ?? { x: -100, y: -100 };
    cursor.style.transform = `translate(${at.x - 3}px, ${at.y - 2}px)`;
    addEventListener(
      'mousemove',
      (e) => {
        sessionStorage.setItem('demo-at', JSON.stringify({ x: e.clientX, y: e.clientY }));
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
    // No link keeps its address on the page, so that the browser never shows one in the corner
    // (whatever comes to be under the hand): it stays a link to whoever looks for one, the app's
    // own links go by script, and a click the app does not take follows the address by hand
    const strip = (link) => {
      if (!link.hasAttribute('href')) return;
      link.dataset.demoHref = link.getAttribute('href');
      link.removeAttribute('href');
      if (!link.hasAttribute('role')) link.setAttribute('role', 'link');
    };
    document.querySelectorAll('a[href]').forEach(strip);
    new MutationObserver((changes) => {
      for (const change of changes) {
        if (change.type === 'attributes') strip(change.target);
        else
          change.addedNodes.forEach((node) => {
            if (node.nodeType !== 1) return;
            if (node.matches('a[href]')) strip(node);
            node.querySelectorAll?.('a[href]').forEach(strip);
          });
      }
    }).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['href'],
    });
    // Nor does the page show the tooltip of a text cut short
    addEventListener(
      'mouseover',
      (e) => {
        for (let el = e.target; el?.removeAttribute; el = el.parentElement) {
          if (el.hasAttribute('title')) el.removeAttribute('title');
        }
      },
      true,
    );
    addEventListener('click', (e) => {
      const link = e.target.closest?.('a[data-demo-href]');
      if (!link || e.defaultPrevented) return;
      e.preventDefault();
      const href = link.dataset.demoHref;
      if (link.target === '_blank') window.open(href);
      else location.assign(href);
    });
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
      const since = this.demo?.recording;
      if (since)
        console.log(
          `  ${((Date.now() - since) / 1000).toFixed(1)}s  ${name} took ${Date.now() - started} ms`,
        );
      return result;
    };
  }
  return Class;
};

/** One browser window, one person signed in: their hand, their captions */
export class Window {
  constructor(demo, layout, label) {
    this.demo = demo;
    this.layout = LAYOUTS[layout];
    // Who this window is, in the strip above it: { text, color }
    this.label = label;
    this.width = this.layout.width / this.layout.scale;
    this.height = this.layout.height / this.layout.scale;
    // When the caption on screen will have been read: the next one waits for it
    this.captionFreeAt = 0;
    this.at = { x: this.width * 0.62, y: this.height * 0.55 };
  }

  /** Chrome as an app window (the page alone, no tabs or address bar), signed in, on the page */
  async open(email, path) {
    const { x, y, width, height, scale } = this.layout;
    this.profile = mkdtempSync(`${tmpdir()}/demo-`);
    // Chrome offers to save no password, and underlines no word as misspelt
    mkdirSync(`${this.profile}/Default`);
    writeFileSync(
      `${this.profile}/Default/Preferences`,
      JSON.stringify({
        credentials_enable_service: false,
        profile: { password_manager_enabled: false },
        browser: { enable_spellchecking: false },
        spellcheck: { dictionaries: [], use_spelling_service: false },
        translate: { enabled: false },
      }),
    );
    this.context = await chromium.launchPersistentContext(this.profile, {
      headless: false,
      viewport: null,
      locale: 'es-UY',
      args: [
        `--force-device-scale-factor=${scale}`,
        `--window-size=${Math.round(width / scale)},${Math.round(height / scale)}`,
        `--window-position=${Math.round(x / scale)},${Math.round(y / scale)}`,
        '--app=data:text/html,',
        '--lang=es-UY',
        '--disable-features=Translate',
        '--hide-scrollbars',
      ],
    });
    await this.context.addInitScript(CURSOR);
    this.page = this.context.pages()[0] ?? (await this.context.newPage());
    await this.page.goto(`${APP}/login`);
    if (email) await this.signIn(email);
    await this.go(path);
    return this.page;
  }

  /** Signed in by a request, as the form would, without the form on screen */
  async signIn(email, password = PASSWORD) {
    const status = await this.page.evaluate(
      async ({ email, password }) => {
        const post = (url, body) =>
          fetch(url, {
            method: 'POST',
            body: JSON.stringify(body),
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'X-XSRF-TOKEN': decodeURIComponent(
                document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? '',
              ),
            },
          });
        await post('/logout', {});
        return (await post('/login', { email, password })).status;
      },
      { email, password },
    );
    if (status >= 400) throw new Error(`${email} could not sign in (${status})`);
  }

  /** Another page, loaded with everything it needs, the hand where it was */
  async go(path) {
    const url = `${APP}${path}`;
    // From the app, the page itself goes: the browser keeps showing it until the next one paints
    if (this.page.url().startsWith(APP)) {
      await this.page.evaluate((url) => {
        window.__demoLeft = true;
        location.assign(url);
      }, url);
      // Until a new page (not this one) has loaded
      for (;;) {
        const arrived = await this.page
          .evaluate(() => !window.__demoLeft && document.readyState === 'complete')
          .catch(() => false);
        if (arrived) break;
        await sleep(50);
      }
    } else await this.page.goto(url);
    await this.page.waitForLoadState('networkidle');
    // Painted, not only loaded
    await this.page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    // The hand nudged where it rests, so that the page notices it (and shows no tooltip there)
    await this.page.mouse.move(this.at.x + 1, this.at.y);
    await this.page.mouse.move(this.at.x, this.at.y);
  }

  /** Someone else signed in (null: nobody), on another page: the change hidden behind a title card */
  async as(email, path, { title, description, password } = {}) {
    const change = async () => {
      if (email) await this.signIn(email, password);
      else await this.signOut();
      await this.go(path);
    };
    if (title) return this.cover(title, description, change, 3400);
    await this.page.evaluate(() => (document.documentElement.style.opacity = '0'));
    await change();
  }

  /**
   * A title card up for at least `ms`, and for as long as `work` takes behind it, whatever page
   * that work ends on: what happens off camera, or a change of page
   */
  async cover(title, description, work, ms = 3200) {
    await this.demo.cover(title, description, work, ms, [this]);
  }

  /** A title card up on this window, on this page and the next, until taken down */
  async raiseCard(title, description) {
    this.demo.cards.push({ who: this, from: this.demo.elapsed });
    await this.page.evaluate(
      (html) => {
        const layer = document.createElement('div');
        layer.dataset.demoKept = '';
        layer.style.cssText =
          'position: fixed; inset: 0; z-index: 2147483640; pointer-events: none';
        layer.innerHTML = html;
        document.documentElement.append(layer);
        sessionStorage.setItem('demo-kept', JSON.stringify({ html, until: Date.now() + 120000 }));
      },
      this.chapterHtml(title, description),
    );
  }

  async lowerCard() {
    const card = this.demo.cards.findLast((c) => c.who === this && c.to === undefined);
    if (card) card.to = this.demo.elapsed;
    await this.page.evaluate(() => {
      sessionStorage.removeItem('demo-kept');
      document.querySelectorAll('[data-demo-kept]').forEach((layer) => layer.remove());
    });
  }

  /** What `work` does, left out of the film: a page that reloads, say, shows only once loaded */
  async cut(work) {
    const from = this.demo.elapsed;
    await work();
    this.demo.fastStretches.push({ from, to: this.demo.elapsed, factor: Infinity });
  }

  async signOut() {
    await this.page.evaluate(() =>
      fetch('/logout', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'X-XSRF-TOKEN': decodeURIComponent(
            document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? '',
          ),
        },
      }),
    );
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
    await locator.waitFor();
    const box = await locator.boundingBox();
    if (box && box.y >= HEADER && box.y + box.height <= this.height - 88) return;
    await locator.evaluate((el, block) => el.scrollIntoView({ behavior: 'smooth', block }), block);
    await sleep(ms);
  }

  /** Where an element's centre is, brought smoothly into view if it is not */
  async centre(locator) {
    await this.reveal(locator);
    // Where it settles: a menu or a dialog still opening moves what is in it
    let box = await locator.boundingBox();
    for (let tries = 0; tries < 20; tries++) {
      await sleep(60);
      const now = await locator.boundingBox();
      const still = Math.abs(now.x - box.x) < 0.5 && Math.abs(now.y - box.y) < 0.5;
      box = now;
      if (still) break;
    }
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  async hover(locator, ms) {
    const { x, y } = await this.centre(locator);
    await this.moveTo(x, y, ms);
  }

  async click(locator, ms) {
    await this.hover(locator, ms);
    await sleep(180);
    // Pressed where it is now (checked again: still there, and nothing over it)
    const box = await locator.boundingBox();
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (Math.hypot(at.x - this.at.x, at.y - this.at.y) > 2) await this.moveTo(at.x, at.y, 250);
    try {
      await locator.click({
        delay: 90,
        position: { x: box.width / 2, y: box.height / 2 },
        timeout: 3000,
      });
    } catch {
      // Something of its own over it (a drop zone over its text): pressed there all the same
      await this.page.mouse.down();
      await sleep(90);
      await this.page.mouse.up();
    }
    await sleep(350);
  }

  /** Text typed key by key, at a person's pace */
  async type(locator, text, { delay = 70 } = {}) {
    await this.click(locator);
    await locator.pressSequentially(text, { delay });
    await sleep(300);
  }

  /** A key pressed, as a hand would */
  async press(key) {
    await sleep(200);
    await this.page.keyboard.press(key);
    await sleep(400);
  }

  /** Files chosen in the system's picker that a click opens */
  async attach(locator, files) {
    const chooser = this.page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null);
    await this.click(locator);
    const picker = await chooser;
    // No picker opened (the click landed on the label, say): the files go to the page's file field
    if (picker) await picker.setFiles(files);
    else await this.page.locator('input[type="file"]').first().setInputFiles(files);
    await sleep(600);
  }

  /** An element taken by the hand to where another is, slowly enough to follow */
  async drag(from, to, { ms = 1400, offset = { x: 0, y: 0 } } = {}) {
    const bottom = this.height - 8;
    let [a, b] = [await from.boundingBox(), await to.boundingBox()];
    const middle = (Math.min(a.y, b.y) + Math.max(a.y + a.height, b.y + b.height)) / 2;
    if (Math.min(a.y, b.y) < HEADER || Math.max(a.y + a.height, b.y + b.height) > bottom) {
      await this.page.evaluate(
        (by) => window.scrollBy({ top: by, behavior: 'smooth' }),
        middle - (HEADER + bottom) / 2,
      );
      await sleep(900);
      [a, b] = [await from.boundingBox(), await to.boundingBox()];
    }
    for (const box of [a, b]) {
      if (box.y < HEADER || box.y + box.height > bottom)
        throw new Error(
          `drag ends must both be on screen (from y ${Math.round(a.y)}, to y ${Math.round(b.y)}, ${Math.round(a.height)} px high)`,
        );
    }
    await this.moveTo(a.x + a.width / 2, a.y + a.height / 2, 650);
    await sleep(250);
    await this.page.mouse.down();
    await this.moveTo(this.at.x, this.at.y - 10, 160);
    const target = await to.boundingBox();
    await this.moveTo(
      target.x + target.width / 2 + offset.x,
      target.y + target.height / 2 + offset.y,
      ms,
    );
    await sleep(350);
    await this.page.mouse.up();
    await sleep(600);
  }

  /** A point of an element's visible part, as fractions of its width and height there */
  async within(locator, fx, fy) {
    const box = await locator.boundingBox();
    const top = Math.max(box.y, 0);
    const bottom = Math.min(box.y + box.height, this.height);
    return { x: box.x + box.width * fx, y: top + (bottom - top) * fy };
  }

  /** An element grabbed where it is (the page left as it is) and moved by so much, as on a drawing */
  async dragBy(locator, dx, dy, ms = 1100) {
    const box = await locator.boundingBox();
    await this.moveTo(box.x + box.width / 2, box.y + box.height / 2, 650);
    await sleep(200);
    await this.page.mouse.down();
    await this.moveTo(this.at.x + dx, this.at.y + dy, ms);
    await sleep(200);
    await this.page.mouse.up();
    await sleep(400);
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
    await locator.evaluate((el, smooth) => {
      const top = el.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
    }, ms > 0);
    await sleep(ms);
  }

  /** A caption at the bottom of the window, for `ms`; the flow waits while it is read */
  async caption(text, ms = 2600, { wait = true } = {}) {
    // Up long enough to be read, not much longer (a short one asked to stay long would sit there),
    // and never over the last one before it was
    const read = readingTime(text);
    ms = Math.min(Math.max(ms, read), Math.round(read * LINGER));
    await sleep(this.captionFreeAt - Date.now());
    // Read in the film's time: in a fast stretch, up that many times longer while filming
    ms = Math.round(ms * this.demo.pace());
    this.captionFreeAt = Date.now() + ms;
    this.demo.captions.push({
      who: this.label?.text,
      text,
      read,
      from: this.demo.elapsed,
      to: this.demo.elapsed + ms / 1000,
    });
    const font = this.demo.font;
    const size = this.layout.width === 1920 ? 27 : 23;
    const html = `<div style="position: fixed; left: 50%; bottom: 30px; transform: translateX(-50%); width: max-content; max-width: 84%;
      padding: 14px 26px; border-radius: 16px; background: rgba(20, 20, 24, .86); color: #fff; text-align: center;
      font: 600 ${size}px/1.35 ${font}; box-shadow: 0 8px 24px rgba(0,0,0,.25); animation: demo-in .25s ease-out">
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
    this.demo.pending.push(gone);
    if (wait) await gone;
  }

  /** A title card over the blurred page, in the app's colours */
  async chapter(title, description, ms = 3200, wait = true) {
    ms = Math.max(ms, readingTime(`${title} ${description ?? ''}`) + 400);
    await this.overlay(this.chapterHtml(title, description), ms, wait);
  }

  chapterHtml(title, description) {
    const font = this.demo.font;
    const [big, small] = this.layout.width === 1920 ? [52, 26] : [38, 21];
    const html = `<div style="position: fixed; inset: 0; display: grid; place-items: center; backdrop-filter: blur(10px);
      background: rgba(255, 250, 245, .72); animation: demo-fade .35s ease-out">
      <div style="max-width: 760px; padding: 0 40px; text-align: center; font-family: ${font}">
        <div style="font: 700 ${big}px/1.15 ${font}; color: #1d1b1a; letter-spacing: -.01em">${title}</div>
        ${description ? `<div style="margin-top: 18px; font: 500 ${small}px/1.4 ${font}; color: #4a4542">${description}</div>` : ''}
        <div style="margin: 26px auto 0; width: 72px; height: 5px; border-radius: 3px; background: #c2541e"></div>
      </div></div><style>@keyframes demo-fade { from { opacity: 0 } to { opacity: 1 } }</style>`;
    return html;
  }

  /** The fast-forward badge shown (its html), or taken away (null), on this page and the next */
  async badge(html) {
    await this.page.evaluate((html) => {
      document.getElementById('demo-badge')?.remove();
      if (!html) return sessionStorage.removeItem('demo-badge');
      sessionStorage.setItem('demo-badge', html);
      const holder = document.createElement('div');
      holder.innerHTML = html;
      document.documentElement.append(holder.firstElementChild);
    }, html);
  }

  async close() {
    await this.context?.close().catch(() => {});
    if (this.profile) rmSync(this.profile, { recursive: true, force: true });
  }
}

/** One video: its windows, its camera */
export class Demo {
  constructor(name) {
    this.name = name;
    this.windows = [];
    this.pending = [];
    // Stretches of the film to run fast, or (factor Infinity) to cut: { from, to, factor }, in seconds of film
    this.fastStretches = [];
    // Every caption ({ who, text, read, from, to }, seconds of raw film) and title card held up, for the report on timing
    this.captions = [];
    this.cards = [];
  }

  /** How many times faster the film is playing right now (1: real time) */
  pace() {
    const last = this.fastStretches.at(-1);
    return last && last.to === undefined && Number.isFinite(last.factor) ? last.factor : 1;
  }

  /** Seconds of the final film a stretch of raw film [from, to] becomes */
  filmSeconds(from, to) {
    let film = to - from;
    for (const s of this.fastStretches) {
      const a = Math.max(from, s.from),
        b = Math.min(to, s.to ?? Infinity);
      if (b > a) film -= (b - a) * (1 - (Number.isFinite(s.factor) ? 1 / s.factor : 0));
    }
    return film;
  }

  /** Captions on screen too briefly to read, or for too long, in the final film: printed after recording */
  captionReport() {
    const lines = [];
    for (const c of this.captions) {
      // Time a title card covers it is not time it is read
      let hidden = 0;
      for (const card of this.cards) {
        const a = Math.max(c.from, card.from),
          b = Math.min(c.to, card.to ?? Infinity);
        if (b > a) hidden += this.filmSeconds(a, b);
      }
      const seen = this.filmSeconds(c.from, c.to) - hidden;
      const read = c.read / 1000;
      if (seen < read * 0.9 || seen > read * LINGER + 0.2)
        lines.push(
          `  ⚠ caption ${seen.toFixed(1)} s (reads in ${read.toFixed(1)} s)${c.who ? ` [${c.who}]` : ''}: ${c.text.replace(/<[^>]+>/g, '')}`,
        );
    }
    lines.unshift(
      `  captions: ${this.captions.length} checked, ${lines.length} off their reading time`,
    );
    return lines;
  }

  /** Seconds of film so far */
  get elapsed() {
    return (Date.now() - this.filmStart) / 1000;
  }

  /**
   * Fast-forward from here: what follows happens at a person's pace, and the video plays it
   * `factor` times faster, a badge in the corner saying so
   */
  async fast(factor = 4) {
    // What is being read stays at a reading pace: the fast stretch starts after it
    await sleep(Math.max(0, ...this.windows.map((w) => w.captionFreeAt)) - Date.now());
    this.fastStretches.push({ from: this.elapsed, factor });
    await Promise.all(this.windows.map((w) => w.badge(badge(factor))));
  }

  /** Back to real time */
  async normal() {
    await Promise.all(this.windows.map((w) => w.badge(null)));
    const last = this.fastStretches.at(-1);
    if (last && last.to === undefined) last.to = this.elapsed;
  }

  /**
   * A window signed in as the given account (null: nobody), on the given page, not yet
   * recording. The first one opened is the one the plain helpers (demo.click…) act on
   */
  async window(email, path, layout = 'full', label = null) {
    const window = new Window(this, layout, label);
    this.windows.push(window);
    await window.open(email, path);
    return window;
  }

  /** The whole screen, one person: its page */
  async open(email, path) {
    return (await this.window(email, path)).page;
  }

  get main() {
    return this.windows[0];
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
    this.filmStart = Date.now();
    await sleep(700);
    // The app's own type (its page loaded), quoted so that it fits in a style attribute
    this.font = (
      await this.main.page.evaluate(async () => {
        await document.fonts.ready;
        return getComputedStyle(document.body).fontFamily;
      })
    ).replaceAll('"', "'");
    this.recording = Date.now();
    await sleep(600);
  }

  /** A title card on every window at once */
  async chapter(title, description, ms = 3200) {
    await Promise.all(this.windows.map((w) => w.chapter(title, description, ms)));
  }

  /**
   * A title card up for at least `ms` on the windows given (every one, by default), and for as
   * long as `work` takes behind it, whatever pages that work ends on: what happens off camera,
   * or a change of page. The card is read; the time behind it is cut from the film
   */
  async cover(title, description, work, ms = 3200, windows = this.windows) {
    await Promise.all(windows.map((w) => w.raiseCard(title, description)));
    await sleep(Math.min(1800, ms));
    const from = this.elapsed;
    await work();
    this.fastStretches.push({ from, to: this.elapsed, factor: Infinity });
    await sleep(ms - 1800);
    await Promise.all(windows.map((w) => w.lowerCard()));
  }

  pause(ms) {
    return sleep(ms);
  }

  /** Recording ends; the film becomes the MP4 for YouTube (H.264, 1080p, starts playing at once) */
  async done() {
    await Promise.all(this.pending);
    await sleep(800);
    this.camera.stdin.write('q');
    await this.filmed;
    await Promise.all(this.windows.map((w) => w.close()));
    const mp4 = `${OUT}/${this.name}.mp4`;
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      this.raw,
      ...this.speeds(),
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

  /** The film cut at each fast stretch, those pieces played faster, all joined again (ffmpeg's arguments) */
  /**
   * Who each window is, in the strip above two side by side, each half in its colour, and a
   * line between them (ffmpeg's filters; none for one window alone)
   */
  decorations() {
    const labelled = this.windows.filter((w) => w.label);
    if (!labelled.length) return '';
    const font = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
    const say = (text) => text.replaceAll('\\', '\\\\').replaceAll("'", '').replaceAll(':', '\\:');
    return [
      `drawbox=x=0:y=0:w=1920:h=${STRIP}:color=0x1d1b1a:t=fill`,
      ...labelled.map(
        ({ label, layout }) =>
          `drawtext=fontfile=${font}:text='${say(label.text)}':fontsize=25:fontcolor=white:box=1:boxcolor=${label.color}:boxborderw=9:x=${layout.x}+(${layout.width}-text_w)/2:y=(${STRIP}-text_h)/2`,
      ),
      `drawbox=x=956:y=0:w=8:h=1080:color=0x1d1b1a:t=fill`,
    ].join(',');
  }

  speeds() {
    const decorations = this.decorations();
    if (!this.fastStretches.length) return decorations ? ['-vf', decorations] : [];
    const pieces = [];
    let at = 0;
    for (const { from, to, factor } of this.fastStretches.toSorted((a, b) => a.from - b.from)) {
      if (from > at) pieces.push([at, from, 1]);
      pieces.push([from, to, factor]);
      at = to;
    }
    if (at !== undefined) pieces.push([at, undefined, 1]);
    // A stretch cut out (factor Infinity) is left out of the film altogether
    const kept = pieces.filter(([, , factor]) => factor !== Infinity);
    const cut = kept.map(
      ([from, to, factor], i) =>
        `[0:v]trim=start=${from}${to === undefined ? '' : `:end=${to}`},setpts=(PTS-STARTPTS)/${factor}[p${i}]`,
    );
    const join = `${kept.map((_, i) => `[p${i}]`).join('')}concat=n=${kept.length}:v=1:a=0,fps=30${decorations ? `,${decorations}` : ''}[film]`;
    return ['-filter_complex', [...cut, join].join(';'), '-map', '[film]'];
  }

  /** The browsers closed and the camera stopped, the film dropped: after a flow fails */
  async abort() {
    this.camera?.kill('SIGKILL');
    await Promise.all(this.windows.map((w) => w.close()));
    if (this.raw) rmSync(this.raw, { force: true });
  }
}

// The plain helpers act on the first window: a flow with one person reads `demo.click(…)`
for (const name of [
  'go',
  'cut',
  'as',
  'moveTo',
  'reveal',
  'centre',
  'hover',
  'click',
  'type',
  'press',
  'attach',
  'drag',
  'dragBy',
  'within',
  'scroll',
  'scrollTo',
  'caption',
  'overlay',
]) {
  Demo.prototype[name] = function (...args) {
    return this.main[name](...args);
  };
}

timed(Window);
