// Icons from public/logo.png: the browser tab, the iPhone home screen, and the app manifest.
// Usage (needs sharp, see README.md): node tools/assets/icons.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const sharp = createRequire(process.env.SHARP_FROM ?? import.meta.url)('sharp');
const at = (p) => new URL(`../../${p}`, import.meta.url).pathname;
const logo = at('public/logo.png'), CREAM = '#f6f2e7';

/** The logo centred on a square: `fill` is how much of the side it takes, `bg` the colour behind it (none: clear). */
async function square(size, fill, bg) {
  const inner = Math.round(size * fill);
  const mark = await sharp(logo).trim().resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: bg ?? { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: mark, gravity: 'centre' }]).png({ compressionLevel: 9 }).toBuffer();
}
/** A .ico holding PNGs, which every browser in use reads. */
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i; head[e] = size % 256; head[e + 1] = size % 256; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(offset, e + 12); offset += data.length;
  });
  return Buffer.concat([head, ...pngs.map((p) => p.data)]);
}

const out = {
  'src/app/icon.png': await square(512, 0.9),
  'src/app/apple-icon.png': await square(180, 0.74, CREAM), // iPhones fill a clear background with black
  'public/icon-192.png': await square(192, 0.9),
  'public/icon-512.png': await square(512, 0.9),
  'public/icon-maskable-512.png': await square(512, 0.62, CREAM), // Android may cut it to a circle: keep to the middle
  'src/app/favicon.ico': ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await square(size, 0.96) })))),
};
for (const [p, data] of Object.entries(out)) { fs.writeFileSync(at(p), data); console.log(p, `${(data.length / 1024).toFixed(1)} KB`); }
