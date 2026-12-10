// Photographs of the ride, taken from the ride itself: the poster, the no-3D version, and the share image.
// Usage: npm run build && npm start, then   node tools/stills.mjs http://localhost:3000   (needs Chrome, playwright-core and sharp)
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const sharp = createRequire(process.env.SHARP_FROM ?? import.meta.url)('sharp');
const url = process.argv[2] ?? 'http://localhost:3000';
const OUT = new URL('../public/world/stills/', import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });

// name -> where on the ride (see src/world/rig.js), and whether the name should be standing in the picture
const WIDE = { arrival: [0, false], statement: [1.47, true], about: [2.36, true], how: [3.66, true], skills: [4.4, true], stop1: [5.45, true], stop2: [6.45, true], stop3: [7.45, true], contact: [8.6, true], finale: [9.95, true] };
const browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });

async function shoot(w, h, jobs) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(`${url}/?tier=high`); await page.waitForFunction(() => document.documentElement.dataset.mode === 'ride', null, { timeout: 60000 }); await page.evaluate(() => window.__world.ready);
  await page.addStyleTag({ content: '.hud,#content,.skip{visibility:hidden!important}.ride{transition:none!important}' });
  await page.evaluate(() => { const { world } = window.__world; world.setDpr(1); world.resize(innerWidth, innerHeight); });
  for (const [file, b, named, opt] of jobs) {
    // Pause the page's own loop for the shot: draw, then copy the canvas in the same tick.
    const data = await page.evaluate(([b, named]) => { const { world } = window.__world; world.title.group.visible = named; for (let i = 0; i < 4; i++) world.draw(b, 12.3, 0); return document.querySelector('canvas.ride').toDataURL('image/png'); }, [b, named]);
    const img = sharp(Buffer.from(data.split(',')[1], 'base64'));
    await (opt?.jpg ? img.jpeg({ quality: 84, mozjpeg: true }) : img.resize(opt?.width ?? w).webp({ quality: opt?.q ?? 76, effort: 6 })).toFile(file);
    console.log(file.split('/').slice(-2).join('/'), `${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
  }
  await page.close();
}
await shoot(1600, 900, Object.entries(WIDE).map(([n, [b, named]]) => [`${OUT}${n}.webp`, b, named, n === 'how' ? { q: 50, width: 1200 } : {}]));
await shoot(900, 1600, [[`${OUT}arrival-tall.webp`, 0, false, { width: 820, q: 74 }]]);
await shoot(1200, 630, [[new URL('../src/app/opengraph-image.jpg', import.meta.url).pathname, 0, true, { jpg: true }]]);
await browser.close();
