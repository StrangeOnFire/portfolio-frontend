// Models: raw downloads -> small GLBs (merged, simplified, quantised, meshopt-compressed).
// Usage: node models.mjs <dir of raw .glb> <dir of Poly Haven sets> <output dir>
// Needs: @gltf-transform/core, @gltf-transform/extensions, @gltf-transform/functions, meshoptimizer, sharp
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(path.join(process.cwd(), 'x.js'));
const { NodeIO, Document, Accessor } = req('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } = req('@gltf-transform/extensions');
const { quantize, reorder, dedup, prune } = req('@gltf-transform/functions');
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const sharp = req('sharp');
const [, , RAW, PH, OUT] = process.argv;
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- geometry helpers
// A "soup" is { pos: Float32Array, uv: Float32Array|null, nor, idx: Uint32Array } in world space.
function* primitives(doc) {
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), T = prim.getAttribute('TEXCOORD_0'), n = P.getCount();
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = T ? new Float32Array(n * 2) : null, v = [], d = [];
      for (let i = 0; i < n; i++) {
        P.getElement(i, v);
        for (let r = 0; r < 3; r++) pos[i * 3 + r] = m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r];
        if (N) { N.getElement(i, d); for (let r = 0; r < 3; r++) nor[i * 3 + r] = m[r] * d[0] + m[4 + r] * d[1] + m[8 + r] * d[2]; }
        if (T) { T.getElement(i, v); uv[i * 2] = v[0]; uv[i * 2 + 1] = v[1]; }
      }
      const idx = prim.getIndices() ? Uint32Array.from(prim.getIndices().getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
      yield { pos, nor, uv, idx, material: prim.getMaterial()?.getName() ?? '', node: node.getName() };
    }
  }
}
const mapPos = (s, f) => { const o = [0, 0, 0]; for (let i = 0; i < s.pos.length; i += 3) { f(s.pos[i], s.pos[i + 1], s.pos[i + 2], o); s.pos[i] = o[0]; s.pos[i + 1] = o[1]; s.pos[i + 2] = o[2]; } return s; };

function weld(s, eps = 1e-4, keepUV = false) {
  const map = new Map(), remap = new Uint32Array(s.pos.length / 3), pos = [], uv = [];
  for (let i = 0; i < remap.length; i++) {
    let k = `${Math.round(s.pos[i * 3] / eps)},${Math.round(s.pos[i * 3 + 1] / eps)},${Math.round(s.pos[i * 3 + 2] / eps)}`;
    if (keepUV && s.uv) k += `|${Math.round(s.uv[i * 2] * 4096)},${Math.round(s.uv[i * 2 + 1] * 4096)}`;
    let j = map.get(k);
    if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]); if (s.uv) uv.push(s.uv[i * 2], s.uv[i * 2 + 1]); }
    remap[i] = j;
  }
  const idx = [];
  for (let t = 0; t < s.idx.length; t += 3) { const a = remap[s.idx[t]], b = remap[s.idx[t + 1]], c = remap[s.idx[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  return { ...s, pos: Float32Array.from(pos), uv: s.uv ? Float32Array.from(uv) : null, nor: null, idx: Uint32Array.from(idx) };
}
function simplify(s, ratio, error = 0.02, flags = []) {
  if (ratio >= 1 || s.idx.length < 120) return s;
  const target = Math.max(36, Math.floor(s.idx.length * ratio / 3) * 3);
  const [idx] = s.uv
    ? MeshoptSimplifier.simplifyWithAttributes(s.idx, s.pos, 3, s.uv, 2, [0.5, 0.5], null, target, error, flags)
    : MeshoptSimplifier.simplify(s.idx, s.pos, 3, target, error, flags);
  return { ...s, idx };
}
// Normals from geometry, split at creases sharper than `deg`. Returns an indexed soup.
function normals(s, deg = 42) {
  const cos = Math.cos(deg * Math.PI / 180), nt = s.idx.length / 3, fn = new Float32Array(s.idx.length), area = new Float32Array(nt), at = new Map();
  for (let t = 0; t < nt; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => s.idx[t * 3 + k] * 3), P = s.pos;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
    area[t] = l; fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l;
  }
  const key = (i) => `${Math.round(s.pos[i * 3] * 1e4)},${Math.round(s.pos[i * 3 + 1] * 1e4)},${Math.round(s.pos[i * 3 + 2] * 1e4)}`;
  const keys = Array.from({ length: s.pos.length / 3 }, (_, i) => key(i));
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const q = keys[s.idx[t * 3 + k]]; (at.get(q) ?? at.set(q, []).get(q)).push(t); }
  const pos = [], nor = [], uv = [], idx = [], seen = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const i = s.idx[t * 3 + k]; let x = 0, y = 0, z = 0;
    for (const q of at.get(keys[i])) if (fn[t * 3] * fn[q * 3] + fn[t * 3 + 1] * fn[q * 3 + 1] + fn[t * 3 + 2] * fn[q * 3 + 2] >= cos) { x += fn[q * 3] * area[q]; y += fn[q * 3 + 1] * area[q]; z += fn[q * 3 + 2] * area[q]; }
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const id = `${i}|${Math.round(x * 60)},${Math.round(y * 60)},${Math.round(z * 60)}`; let j = seen.get(id);
    if (j === undefined) { j = pos.length / 3; seen.set(id, j); pos.push(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]); nor.push(x, y, z); if (s.uv) uv.push(s.uv[i * 2], s.uv[i * 2 + 1]); }
    idx.push(j);
  }
  return { ...s, pos: Float32Array.from(pos), nor: Float32Array.from(nor), uv: s.uv ? Float32Array.from(uv) : null, idx: Uint32Array.from(idx) };
}
function merge(list) {
  let n = 0, m = 0; for (const s of list) { n += s.pos.length / 3; m += s.idx.length; }
  const o = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: list.every((s) => s.uv) ? new Float32Array(n * 2) : null, col: list.every((s) => s.col) ? new Uint8Array(n * 4) : null, mat: list.every((s) => s.mat) ? new Uint8Array(n * 4) : null, idx: new Uint32Array(m) };
  let a = 0, b = 0;
  for (const s of list) { const c = s.pos.length / 3; o.pos.set(s.pos, a * 3); o.nor.set(s.nor, a * 3); if (o.uv) o.uv.set(s.uv, a * 2); if (o.col) o.col.set(s.col, a * 4); if (o.mat) o.mat.set(s.mat, a * 4); for (let i = 0; i < s.idx.length; i++) o.idx[b + i] = s.idx[i] + a; a += c; b += s.idx.length; }
  return o;
}
const fill4 = (n, v) => { const a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) a.set(v, i * 4); return a; };
const lin = (hex) => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return Math.round(255 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); });

async function write(name, meshes, materials = {}) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), mats = {};
  for (const k in materials) {
    const M = doc.createMaterial(k).setRoughnessFactor(materials[k].rough ?? 1).setMetallicFactor(materials[k].metal ?? 0).setDoubleSided(!!materials[k].double);
    if (materials[k].mask) M.setAlphaMode('MASK').setAlphaCutoff(materials[k].mask);
    for (const [slot, img] of Object.entries(materials[k].tex ?? {})) { const t = doc.createTexture(k + slot).setImage(await img).setMimeType('image/webp'); M[`set${slot}Texture`](t); doc.createExtension(EXTTextureWebP).setRequired(true); }
    mats[k] = M;
  }
  let tris = 0, verts = 0;
  for (const [k, s] of Object.entries(meshes)) {
    const n = s.pos.length / 3; verts += n; tris += s.idx.length / 3;
    const acc = (t, arr, norm) => { const a = doc.createAccessor().setType(t).setArray(arr).setBuffer(buf); if (norm) a.setNormalized(true); return a; };
    const prim = doc.createPrimitive().setIndices(acc('SCALAR', n > 65535 ? s.idx : Uint16Array.from(s.idx))).setAttribute('POSITION', acc('VEC3', s.pos)).setAttribute('NORMAL', acc('VEC3', s.nor));
    if (s.uv) prim.setAttribute('TEXCOORD_0', acc('VEC2', s.uv));
    if (s.col) prim.setAttribute('COLOR_0', acc('VEC4', s.col, true));
    if (s.mat) prim.setAttribute('_MAT', acc('VEC4', s.mat, true));
    if (s.material && mats[s.material]) prim.setMaterial(mats[s.material]);
    scene.addChild(doc.createNode(k).setMesh(doc.createMesh(k).addPrimitive(prim)));
  }
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8, quantizeGeneric: 8, pattern: /^(POSITION|NORMAL|TEXCOORD|COLOR)/ }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const f = path.join(OUT, name + '.glb'); await io.write(f, doc);
  console.log(name.padEnd(12), Math.round(tris), 'tris', verts, 'verts', (fs.statSync(f).size / 1024).toFixed(0) + ' KB');
}
const webp = (file, size, q = 78) => sharp(file).resize(size, size).webp({ quality: q, effort: 6 }).toBuffer();

// ---------------------------------------------------------------- tuk-tuk (hero)
// Vehicle space: metres, +Y up, forward is -Z, origin on the ground between the axles.
async function tuktuk() {
  const G = '#3b7d5d', Y = '#e6d93f', CREAM = '#d8cfae';
  // colour, metalness, roughness, emissive kind (0 none, 1 head, 2 tail, 3 amber, 4 roof sign), clearcoat
  const M = {
    Blue: [G, 0, .38, 0, 1], Blue_light: ['#4a9270', 0, .38, 0, 1], Blue_darker: ['#2d664b', 0, .5, 0, 1],
    Yellow: [Y, 0, .36, 0, 1], Yellow_2: [Y, 0, .4, 0, 1], Yellow_light: ['#efe262', 0, .4, 0, 1],
    Pink: ['#12241c', 0, .5, 0, .6], Pink_dark: ['#14281f', 0, .6, 0, 0], Pink_truby: ['#1b1d1c', 1, .35, 0, 0],
    Chrome: ['#e9eaec', 1, .14, 0, 0], Chrome_2: ['#8e9296', 1, .34, 0, 0], Gvozdi: ['#9a9c9e', 1, .4, 0, 0], lambert1: ['#3a3c3d', .6, .5, 0, 0],
    Tent: [Y, 0, .82, 0, 0], Verevka: ['#d9d2bd', 0, .9, 0, 0],
    Divan_1: [CREAM, 0, .62, 0, 0], Divan_3: ['#cfc6a3', 0, .62, 0, 0], Divan_2: ['#2f6a4f', 0, .55, 0, 0], Divan_4: ['#2f6a4f', 0, .55, 0, 0],
    Rezina: ['#111212', 0, .85, 0, 0], Shina: ['#141414', 0, .9, 0, 0], Black: ['#151616', 0, .6, 0, 0], Niz_mashiny: ['#141513', 0, .9, 0, 0],
    Panel: ['#26302b', 0, .5, 0, 0], Pedal: ['#8f8f8f', 1, .4, 0, 0], Tablo_1: ['#f4efe0', 0, .4, 4, 0], material: ['#1d1f1e', 0, .5, 0, 0], Rul_ruchka: ['#1a1a1a', 0, .8, 0, 0], Ruchka: ['#1a1a1a', 0, .8, 0, 0], Zerkalo: ['#dfe3e6', 1, .05, 0, 0],
    Chemodan: ['#6b3f22', 0, .6, 0, 0], Fary_yellow: ['#fff3d0', 0, .2, 1, 0], Taxi: ['#f0d93c', 0, .5, 4, 0],
    Knopka_1: ['#5dbc84', 0, .4, 0, 0], Knopka_2: [Y, 0, .4, 0, 0], Knopka_3: ['#b3131a', 0, .25, 2, 0], Knopka_4: ['#e08a1e', 0, .25, 3, 0],
    Flazhok_1: ['#f4f1e8', 0, .8, 0, 0], Flazhok_2: ['#f08a1c', 0, .8, 0, 0], Flazhok_3: ['#2f8f57', 0, .8, 0, 0],
  };
  const DROP = /typeMesh1|typeMesh3/; // "TAXI" and the front lettering: replaced by our own decals
  const ratio = (s) => {
    const t = s.idx.length / 3;
    if (/Rectangle00|Line020|Circle010/.test(s.node)) return .035;
    if (/Rezina|Steklo/.test(s.material) && t > 5000) return .06;
    if (s.material === 'Verevka') return .12;
    if (/Flazhok/.test(s.material)) return .5;
    if (t > 2000) return .3; if (t > 700) return .5; return 1;
  };
  const K = 42.5, parts = [], glass = [];
  for (let s of primitives(await io.read(path.join(RAW, 'tuktuk.glb')))) {
    if (DROP.test(s.node)) continue;
    const id = s.node;
    mapPos(s, (x, y, z, o) => { o[0] = -z * K; o[1] = (y + .02295) * K; o[2] = (x + .005) * K; });
    s.uv = null;
    s = normals(simplify(weld(s), ratio(s), /Rectangle00|Line020|Circle010/.test(id) ? .006 : .01), 38);
    const [hex, metal, rough, em, coat] = M[s.material] ?? ['#777777', 0, .6, 0, 0], n = s.pos.length / 3;
    let part = 0; // 1 front wheel, 2 rear wheels, 3 steered front end, 4 bunting
    if (/Flazhok|Verevka/.test(s.material)) part = 4;
    else if (/polySurface(75|76|78|79|83|89)_/.test(id) || /pCylinder61_Chrome_2/.test(id)) part = 1;
    else if (/polySurface(97|112)_/.test(id)) part = 2;
    else if (/polyToSubd1|pCylinder61_|polySurface74_Black/.test(id)) part = 3;
    if (s.material === 'Steklo') { s.col = fill4(n, [...lin('#aebfc0'), 255]); s.mat = fill4(n, [0, 20, 0, 0]); glass.push(s); continue; }
    s.col = fill4(n, [...lin(hex), 255]);
    const plate = /pCube5_Yellow_2/.test(id) ? 5 : em; // the number plate has its own little lamp
    s.mat = fill4(n, [Math.round(metal * 255), Math.round(rough * 255), plate * 40 + (coat ? 20 : 0), part * 40]);
    parts.push(s);
  }
  const body = merge(parts);
  // Light version for reflections, traffic and phones.
  const lo = merge(parts.filter((s) => !/Rectangle00|Line020|Circle010|Verevka|Knopka_[12]|Gvozdi/.test(s.node)).map((s) => {
    const t = normals(simplify(weld(s), .32, .03), 50), n = t.pos.length / 3; t.col = fill4(n, [...s.col.slice(0, 4)]); t.mat = fill4(n, [...s.mat.slice(0, 4)]); return t;
  }));
  await write('tuktuk', { body, lo, glass: merge(glass) });
}

// ---------------------------------------------------------------- coconut palms
async function palm() {
  const S = {}; for (const s of primitives(await io.read(path.join(RAW, 'palm.glb')))) S[s.material] = s;
  // Two trunks share each mesh: split into connected pieces, then give each piece to the nearer tree.
  const pieces = (s) => {
    const w = weld(s, 1e-4, true), p = weld(s, 1e-4), n = p.pos.length / 3, par = Array.from({ length: n }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let t = 0; t < p.idx.length; t += 3) { par[find(p.idx[t])] = find(p.idx[t + 1]); par[find(p.idx[t + 1])] = find(p.idx[t + 2]); }
    const k = (a, i) => `${Math.round(a[i * 3] * 1e4)},${Math.round(a[i * 3 + 1] * 1e4)},${Math.round(a[i * 3 + 2] * 1e4)}`, at = new Map(); for (let i = 0; i < n; i++) at.set(k(p.pos, i), i);
    const g = new Map(); for (let t = 0; t < w.idx.length; t += 3) { const r = find(at.get(k(w.pos, w.idx[t]))); (g.get(r) ?? g.set(r, []).get(r)).push(w.idx[t], w.idx[t + 1], w.idx[t + 2]); }
    return [...g.values()].map((idx) => { let c = [0, 0, 0], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of idx) for (let a = 0; a < 3; a++) { const v = w.pos[i * 3 + a]; c[a] += v / idx.length; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } return { ...w, idx: Uint32Array.from(idx), c, lo, hi }; });
  };
  const trunks = pieces(S.Tree_0Mat).sort((a, b) => (b.hi[1] - b.lo[1]) - (a.hi[1] - a.lo[1])).slice(0, 2);
  const tops = trunks.map((t) => { let best = -1e9, p = [0, 0, 0], b = [0, 0, 0], n = 0; for (const i of t.idx) if (t.pos[i * 3 + 1] > best) { best = t.pos[i * 3 + 1]; p = [...t.pos.slice(i * 3, i * 3 + 3)]; } for (const i of t.idx) if (t.pos[i * 3 + 1] < t.lo[1] + .05) { for (let a = 0; a < 3; a++) b[a] += t.pos[i * 3 + a]; n++; } return { top: p, base: b.map((v) => v / n) }; });
  const owner = (q) => { const d = tops.map((t) => Math.hypot(q.c[0] - t.top[0], (q.c[1] - t.top[1]) * .6, q.c[2] - t.top[2])); return d[0] <= d[1] ? 0 : 1; };
  const out = {};
  for (const ti of [0, 1]) {
    const shift = (s) => mapPos({ ...s, pos: s.pos.slice() }, (x, y, z, o) => { o[0] = x - tops[ti].base[0]; o[1] = y - tops[ti].base[1]; o[2] = z - tops[ti].base[2]; });
    const done = (s, r, tint, e = .02) => { const t = normals(simplify(shift(s), r, e), 60); t.col = fill4(t.pos.length / 3, [...lin(tint), 255]); return t; };
    const bark = [done(trunks[ti], .7, '#ffffff')];
    for (const q of pieces(S.Tree_3Mat)) if (owner(q) === ti) bark.push(done(q, .35, '#b9c79a', .04));
    for (const q of pieces(S.Tree_4Mat)) if (owner(q) === ti) bark.push(done(q, .06, '#a87f3f', .3));
    const leaf = pieces(S.Tree_2Mat).filter((q) => owner(q) === ti).map((q) => done(q, 1, '#ffffff'));
    out[`bark${ti}`] = { ...merge(bark.filter((s) => s.idx.length)), material: 'bark' };
    out[`leaf${ti}`] = { ...merge(leaf), material: 'leaf' };
    let h = 0; for (let i = 1; i < out[`leaf${ti}`].pos.length; i += 3) h = Math.max(h, out[`leaf${ti}`].pos[i]);
    console.log('  palm', ti, 'height', h.toFixed(2), 'top', tops[ti].top.map((v, a) => (v - tops[ti].base[a]).toFixed(2)).join(','), 'bark', out[`bark${ti}`].idx.length / 3, 'leaf', out[`leaf${ti}`].idx.length / 3);
  }
  const doc = await io.read(path.join(RAW, 'palm.glb')), tex = (n, k) => Buffer.from(doc.getRoot().listMaterials().find((m) => m.getName() === n)[k]().getImage());
  await write('palm', out, {
    bark: { tex: { BaseColor: webp(tex('Tree_0Mat', 'getBaseColorTexture'), 512, 72), Normal: webp(tex('Tree_0Mat', 'getNormalTexture'), 512, 76) } },
    leaf: { double: true, mask: .35, rough: .6, tex: { BaseColor: sharp(tex('Tree_2Mat', 'getBaseColorTexture')).resize(1024, 1024).webp({ quality: 78, alphaQuality: 90, effort: 6 }).toBuffer() } },
  });
}

// ---------------------------------------------------------------- cliff, car, chair
async function cliff() {
  const [s] = [...primitives(await io.read(path.join(PH, 'mountainside/mountainside.gltf')))], d = path.join(PH, 'mountainside/textures');
  const f = (re) => path.join(d, fs.readdirSync(d).find((n) => re.test(n))), w = weld(s, 1e-4, true);
  await write('cliff', { hi: { ...normals(simplify(w, .055, .05), 70), material: 'rock' }, lo: { ...normals(simplify(w, .012, .2), 80), material: 'rock' } },
    { rock: { double: true, tex: { BaseColor: webp(f(/diff/i), 1024, 78), Normal: webp(f(/nor/i), 1024, 82) } } });
}
async function car() {
  const list = [...primitives(await io.read(path.join(RAW, 'ambassador.glb')))].filter((s) => s.material);
  // Model faces +X; turn it to face -Z and drop it on the road.
  const fix = (s) => mapPos(s, (x, y, z, o) => { o[0] = z; o[1] = y + .016; o[2] = -(x + .12); });
  const body = merge(list.filter((s) => s.material === 'blinn1').map((s) => normals(simplify(weld(fix(s), 1e-4, true), /Wheel/.test(s.node) ? .45 : .5, .01), 45)));
  const glass = merge(list.filter((s) => s.material === 'blinn2').map((s) => normals(weld(fix(s), 1e-4, true), 45)));
  const doc = await io.read(path.join(RAW, 'ambassador.glb')), m = doc.getRoot().listMaterials().find((q) => q.getName() === 'blinn1');
  await write('car', { body: { ...body, material: 'body' }, glass: { ...glass, uv: null } }, { body: { metal: 1, double: true, tex: { BaseColor: webp(Buffer.from(m.getBaseColorTexture().getImage()), 512, 80), Normal: webp(Buffer.from(m.getNormalTexture().getImage()), 512, 80), MetallicRoughness: webp(Buffer.from(m.getMetallicRoughnessTexture().getImage()), 512, 74) } } });
}
async function chair() {
  const [s] = [...primitives(await io.read(path.join(PH, 'plastic_monobloc_chair_01/plastic_monobloc_chair_01.gltf')))];
  await write('chair', { chair: { ...normals(simplify(weld({ ...s, uv: null }), .42, .02), 50), uv: null } });
}
// ---------------------------------------------------------------- zebu: a scanned figurine, stood up and cut off its base
async function texel(doc, name) {
  const m = doc.getRoot().listMaterials().find((q) => q.getName() === name), sg = m.getExtension('KHR_materials_pbrSpecularGlossiness');
  const t = sg?.getDiffuseTexture() ?? m.getBaseColorTexture(), f = sg?.getDiffuseFactor() ?? m.getBaseColorFactor();
  if (!t) return () => f.slice(0, 3).map((v) => Math.round(v * 255));
  const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const L = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return (u, v) => { const x = Math.min(info.width - 1, Math.floor((((u % 1) + 1) % 1) * info.width)), y = Math.min(info.height - 1, Math.floor((((v % 1) + 1) % 1) * info.height)), i = (y * info.width + x) * info.channels; return [0, 1, 2].map((k) => Math.round(255 * L(data[i + k]) * f[k])); };
}
async function coloured(file) {
  const doc = await io.read(file), out = [];
  for (const s of primitives(doc)) {
    const at = await texel(doc, s.material), n = s.pos.length / 3, w = weld(s, 1e-5, true); w.col = new Uint8Array((w.pos.length / 3) * 4);
    for (let i = 0; i < w.pos.length / 3; i++) w.col.set([...(w.uv ? at(w.uv[i * 2], w.uv[i * 2 + 1]) : at(0, 0)), 255], i * 4);
    out.push(w);
  }
  return out;
}
/** After geometry changes, take each vertex's colour from the nearest original vertex. */
function recolour(t, src) {
  const cell = src.cell, grid = new Map(), k = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < src.pos.length / 3; i++) { const q = k(src.pos[i * 3], src.pos[i * 3 + 1], src.pos[i * 3 + 2]); (grid.get(q) ?? grid.set(q, []).get(q)).push(i); }
  t.col = new Uint8Array((t.pos.length / 3) * 4);
  for (let i = 0; i < t.pos.length / 3; i++) {
    const [x, y, z] = t.pos.slice(i * 3, i * 3 + 3), c = [x, y, z].map((v) => Math.floor(v / cell)); let best = 1e9, bi = 0;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) for (const j of grid.get(`${c[0] + a},${c[1] + b},${c[2] + d}`) ?? []) { const q = (src.pos[j * 3] - x) ** 2 + (src.pos[j * 3 + 1] - y) ** 2 + (src.pos[j * 3 + 2] - z) ** 2; if (q < best) { best = q; bi = j; } }
    t.col.set(src.col.slice(bi * 4, bi * 4 + 4), i * 4);
  }
  return t;
}
async function zebu() {
  const parts = await coloured(path.join(RAW, 'zebu.glb')), all = merge(parts.map((s) => ({ ...s, nor: new Float32Array(s.pos.length), uv: null })));
  // The base is the biggest flat thing: find the direction most surface faces.
  const bins = new Map(), N = [0, 0, 0];
  for (let t = 0; t < all.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => all.idx[t + k] * 3), P = all.pos, u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n); if (!l) continue; n = n.map((x) => x / l); const q = n.map((x) => Math.round(x * 6)).join(); const e = bins.get(q) ?? [0, 0, 0, 0]; e[0] += l; for (let k = 0; k < 3; k++) e[k + 1] += n[k] * l; bins.set(q, e); }
  const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0]; for (let k = 0; k < 3; k++) N[k] = top[k + 1]; let l = Math.hypot(...N); for (let k = 0; k < 3; k++) N[k] /= l;
  const n = all.pos.length / 3, dot = (i, d) => all.pos[i * 3] * d[0] + all.pos[i * 3 + 1] * d[1] + all.pos[i * 3 + 2] * d[2];
  const hs = Array.from({ length: n }, (_, i) => dot(i, N)); let lo = Math.min(...hs), hi = Math.max(...hs);
  // Up is the side with the longer reach away from the base (where most points crowd the plane).
  const crowd = (a, b) => hs.filter((h) => h > a && h < b).length, span = hi - lo, up = crowd(lo, lo + span * 0.12) > crowd(hi - span * 0.12, hi) ? N : N.map((v) => -v);
  let best = null; // refine: the base's underside should be perfectly level
  const H = Array.from({ length: n }, (_, i) => dot(i, up)); lo = Math.min(...H); hi = Math.max(...H); const s2 = hi - lo, cut = lo + s2 * 0.085;
  // long axis in the ground plane
  const e1 = Math.abs(up[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], d1 = e1[0] * up[0] + e1[1] * up[1] + e1[2] * up[2]; let A = e1.map((v, k) => v - up[k] * d1); l = Math.hypot(...A); A = A.map((v) => v / l); const B = [up[1] * A[2] - up[2] * A[1], up[2] * A[0] - up[0] * A[2], up[0] * A[1] - up[1] * A[0]];
  let mx = 0, my = 0, m = 0; for (let i = 0; i < n; i++) if (H[i] > cut) { mx += dot(i, A); my += dot(i, B); m++; } mx /= m; my /= m;
  let xx = 0, xy = 0, yy = 0; for (let i = 0; i < n; i++) if (H[i] > cut) { const x = dot(i, A) - mx, y = dot(i, B) - my; xx += x * x; xy += x * y; yy += y * y; }
  let ang = 0.5 * Math.atan2(2 * xy, xx - yy), F = A.map((v, k) => v * Math.cos(ang) + B[k] * Math.sin(ang));
  let top_ = 0, c = -1e9; for (let i = 0; i < n; i++) if (H[i] > c) { c = H[i]; top_ = i; } const mid = F[0] * (A[0] * mx + B[0] * my) + F[1] * (A[1] * mx + B[1] * my) + F[2] * (A[2] * mx + B[2] * my); if (dot(top_, F) < mid) F = F.map((v) => -v);
  const R = [up[1] * F[2] - up[2] * F[1], up[2] * F[0] - up[0] * F[2], up[0] * F[1] - up[1] * F[0]], k = 1.75 / (hi - cut);
  const o = { ...all, pos: new Float32Array(all.pos.length) }; const cx = mid, cy = R[0] * (A[0] * mx + B[0] * my) + R[1] * (A[1] * mx + B[1] * my) + R[2] * (A[2] * mx + B[2] * my);
  for (let i = 0; i < n; i++) { o.pos[i * 3] = (dot(i, R) - cy) * k; o.pos[i * 3 + 1] = (H[i] - cut) * k; o.pos[i * 3 + 2] = -(dot(i, F) - (F === F ? cx : cx)) * k; }
  // Cut the base away, and anything still green.
  o.idx = Uint32Array.from((() => { const r = []; for (let t = 0; t < o.idx.length; t += 3) { const v = [0, 1, 2].map((q) => o.idx[t + q]); if (v.some((i) => o.pos[i * 3 + 1] < -0.02) || v.every((i) => o.col[i * 4 + 1] > o.col[i * 4] * 1.12 && o.col[i * 4 + 1] > o.col[i * 4 + 2] * 1.3)) continue; r.push(...v); } return r; })());
  const src = { pos: o.pos, col: o.col, cell: 0.05 }, g = recolour(normals(simplify(weld(o, 1e-3), 0.16, 0.02), 70), src); g.uv = null;
  await write('zebu', { zebu: g });
}
async function boat() {
  const parts = await coloured(path.join(RAW, 'boat.glb')), all = merge(parts.map((s) => ({ ...s, nor: new Float32Array(s.pos.length), uv: null })));
  const k = 13 / 1314; for (let i = 0; i < all.pos.length; i += 3) { const [x, y, z] = all.pos.slice(i, i + 3); all.pos[i] = z * k; all.pos[i + 1] = y * k + 1.6; all.pos[i + 2] = -x * k; }
  const g = recolour(normals(simplify(weld(all, 1e-3), 0.4, 0.02), 40), { pos: all.pos, col: all.col, cell: 0.4 }); g.uv = null;
  await write('boat', { boat: g });
}
for (const job of (process.argv[5] ? process.argv.slice(5) : ['tuktuk', 'palm', 'cliff', 'car', 'chair', 'zebu', 'boat'])) await ({ tuktuk, palm, cliff, car, chair, zebu, boat })[job]();
