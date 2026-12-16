/**
 * Records the demo videos: `node demos/record.mjs [flow…]` (all of demos/flows/ when none is named),
 * against the app at DEMO_APP_URL (http://localhost:8000 by default). The MP4s go to storage/demos/.
 */
import { readdirSync } from 'node:fs';
import { Demo, OUT } from './lib.mjs';

const wanted = process.argv.slice(2);
const flows = readdirSync(new URL('./flows/', import.meta.url))
  .filter((file) => file.endsWith('.mjs'))
  .map((file) => file.replace(/\.mjs$/, ''))
  .filter((name) => !wanted.length || wanted.some((w) => name.includes(w)))
  .sort();

for (const name of flows) {
  const started = Date.now();
  const demo = new Demo(name);
  try {
    const { default: flow } = await import(`./flows/${name}.mjs`);
    await flow(demo);
    console.log(`✓ ${await demo.done()} (${Math.round((Date.now() - started) / 1000)} s)`);
    // Captions the film shows too briefly to read, or for too long
    for (const line of demo.captionReport()) console.log(line);
  } catch (error) {
    // What the screen showed when it failed, next to the videos
    const shot = `${OUT}/${name}.failed.png`;
    await demo.main?.page.screenshot({ path: shot }).catch(() => {});
    await demo.abort();
    console.error(`✗ ${name}: ${error.message} (see ${shot})`);
    process.exitCode = 1;
  }
}
