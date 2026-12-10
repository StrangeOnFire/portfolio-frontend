// Surface textures (Poly Haven, CC0): 1K JPG sets -> WebP. Keeps colour, normal (OpenGL) and ARM.
// Usage: node textures.mjs <dir of downloaded sets> <output dir>   (needs `sharp`)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const sharp = createRequire(path.join(process.cwd(), 'x.js'))('sharp');
const [, , SRC, OUT] = process.argv;
const SETS = {
  asphalt: ['asphalt_02', 1024], pavers: ['concrete_pavers_02', 1024], concrete: ['concrete_wall_008', 1024],
  plaster: ['worn_plaster_wall', 1024], rockface: ['rock_face_03', 1024],
};
fs.mkdirSync(OUT, { recursive: true });
let total = 0;
for (const [out, [set, size]] of Object.entries(SETS)) for (const [map, q] of [['diffuse', 76], ['nor_gl', 82], ['arm', 70]]) {
  const f = path.join(OUT, `${out}_${{ diffuse: 'c', nor_gl: 'n', arm: 'arm' }[map]}.webp`);
  await sharp(path.join(SRC, set, `${map}.jpg`)).resize(size, size).webp({ quality: q, effort: 6 }).toFile(f);
  total += fs.statSync(f).size;
  console.log(path.basename(f), (fs.statSync(f).size / 1024).toFixed(0) + ' KB');
}
console.log('total', (total / 1048576).toFixed(2), 'MB');
