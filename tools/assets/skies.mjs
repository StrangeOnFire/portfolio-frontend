// Skies: Radiance .hdr panoramas (Poly Haven, CC0) -> small LDR images that still carry HDR range.
// Only the upper hemisphere is kept. Each channel is stored as (c / (1 + c)) ^ (1 / 2.2), and the sky
// shader inverts that, so the glow around the sun stays bright enough to bloom.
// Usage: node skies.mjs <dir with .hdr files> <output dir>      (needs `sharp`)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const sharp = createRequire(path.join(process.cwd(), 'x.js'))('sharp');
const [, , SRC, OUT] = process.argv;

function readHDR(file) {
  const b = fs.readFileSync(file);
  let o = 0;
  const line = () => { let s = ''; while (b[o] !== 10) s += String.fromCharCode(b[o++]); o++; return s; };
  if (!line().startsWith('#?')) throw new Error('not a Radiance file');
  while (line() !== '');
  const [, h, , w] = line().split(' ').map((v, i) => (i % 2 ? +v : v));
  const px = new Float32Array(w * h * 3), scan = new Uint8Array(w * 4);
  for (let y = 0; y < h; y++) {
    if (b[o] !== 2 || b[o + 1] !== 2) throw new Error('unsupported scanline');
    o += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) {
      let n = b[o++];
      if (n > 128) { n -= 128; scan.fill(b[o++], c * w + x, c * w + x + n); x += n; }
      else { for (let k = 0; k < n; k++) scan[c * w + x++] = b[o++]; }
    }
    for (let x = 0; x < w; x++) {
      const f = Math.pow(2, scan[3 * w + x] - 136), i = (y * w + x) * 3;
      px[i] = scan[x] * f; px[i + 1] = scan[w + x] * f; px[i + 2] = scan[2 * w + x] * f;
    }
  }
  return { w, h, px };
}

async function convert(name, out, { gain = 1, clamp = 1e9, sizes, median = 0, blur = 0, quality = 84 }) {
  const { w, h, px } = readHDR(path.join(SRC, `${name}.hdr`));
  const H = h / 2, raw = Buffer.alloc(w * H * 3);
  for (let i = 0; i < raw.length; i++) {
    const c = Math.min(Math.max(px[i], 0), clamp) * gain;
    raw[i] = Math.round(255 * Math.pow(c / (1 + c), 1 / 2.2));
  }
  let img = sharp(raw, { raw: { width: w, height: H, channels: 3 } });
  if (median) img = sharp(await img.median(median).raw().toBuffer(), { raw: { width: w, height: H, channels: 3 } });
  if (blur) img = sharp(await img.blur(blur).raw().toBuffer(), { raw: { width: w, height: H, channels: 3 } });
  const base = await img.raw().toBuffer();
  for (const [sw, tag] of sizes) {
    const f = path.join(OUT, `${out}${tag}.webp`);
    await sharp(base, { raw: { width: w, height: H, channels: 3 } }).resize(sw, sw / 4, { kernel: 'lanczos3' })
      .webp({ quality, smartSubsample: true, effort: 6 }).toFile(f);
    console.log(path.basename(f), (fs.statSync(f).size / 1024).toFixed(0) + ' KB');
  }
}

fs.mkdirSync(OUT, { recursive: true });
await convert('belfast_sunset_puresky', 'sunset', { gain: 0.75, sizes: [[4096, ''], [2048, '-sm']], quality: 94 });
await convert('qwantani_dusk_2_puresky', 'dusk', { gain: 0.6, blur: 1.2, sizes: [[1024, '']], quality: 88 });
await convert('qwantani_moonrise_puresky', 'night', { gain: 0.5, clamp: 6, median: 11, blur: 14, sizes: [[512, '']], quality: 92 });
