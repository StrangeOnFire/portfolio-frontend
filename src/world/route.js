// The road: one closed loop round the bay. Seen from above it is a heart, which the visitor only
// learns at the very end. Everything in the world is placed by (s, d, h): metres along the road,
// metres to the right of its centre line, metres above its surface.
import { CatmullRomCurve3, Vector3 } from 'three';

export const ROAD_Y = 3.6; // road surface above sea level

// Western half, from the southern tip clockwise to the notch, as [x, z] with north at -z.
const WEST = [[0, 262], [-16, 256], [-52, 218], [-108, 160], [-164, 94], [-208, 24], [-233, -50], [-228, -122], [-190, -180], [-136, -206], [-86, -196], [-48, -164], [-20, -138], [0, -131]];
const LOOP = [...WEST, ...WEST.slice(1, -1).reverse().map(([x, z]) => [-x, z])];
const curve = new CatmullRomCurve3(LOOP.map(([x, z]) => new Vector3(x, 0, z)), true, 'centripetal');
curve.arcLengthDivisions = 2000;

export const L = curve.getLength();
const N = Math.round(L); // one sample a metre
const X = new Float32Array(N + 1), Z = new Float32Array(N + 1), TX = new Float32Array(N + 1), TZ = new Float32Array(N + 1);
{
  const p = new Vector3(), t = new Vector3();
  for (let i = 0; i <= N; i++) {
    curve.getPointAt((i % N) / N, p); curve.getTangentAt((i % N) / N, t);
    X[i] = p.x; Z[i] = p.z; const l = Math.hypot(t.x, t.z); TX[i] = t.x / l; TZ[i] = t.z / l;
  }
}
const wrap = (s) => ((s % L) + L) % L;

/** Road frame at s: position (x, z) and unit tangent (tx, tz). Writes into `out`. */
export function frame(s, out) {
  const f = (wrap(s) / L) * N, i = Math.floor(f), k = f - i, j = Math.min(i + 1, N);
  out.x = X[i] + (X[j] - X[i]) * k; out.z = Z[i] + (Z[j] - Z[i]) * k;
  const tx = TX[i] + (TX[j] - TX[i]) * k, tz = TZ[i] + (TZ[j] - TZ[i]) * k, l = Math.hypot(tx, tz);
  out.tx = tx / l; out.tz = tz / l;
  return out;
}
const _f = {};
/** World position of (s, d, h). `d` is metres to the right of the centre line. */
export function at(s, d, h, v) {
  frame(s, _f);
  return v.set(_f.x - _f.tz * d, ROAD_Y + h, _f.z + _f.tx * d);
}
/** Yaw that turns an object facing -Z to face along the road at s. */
export const yaw = (s) => { frame(s, _f); return Math.atan2(-_f.tx, -_f.tz); };
/** Signed bend at s, in radians per metre (positive = turning right). */
export function bend(s) {
  const a = {}, b = {}; frame(s - 4, a); frame(s + 4, b);
  return Math.asin(Math.max(-1, Math.min(1, a.tx * b.tz - a.tz * b.tx))) / 8;
}

// Stretches of the loop, as fractions of its length.
export const S = {
  start: 34,
  tunnelIn: L * 0.437, tunnelOut: L * 0.563,
  bazaarIn: L * 0.585, bazaarOut: L * 0.705,
  stop1: 1140, stop2: 1242, stop3: 1344,
  cityOut: L * 0.93,
  chai: L - 46, end: L - 42,
};

// There is a cow in the tunnel. The rickshaw's line bends out to the middle lane to pass it, then back.
export const COW_S = (S.tunnelIn + S.tunnelOut) / 2 - 34;
export const dodge = (s) => -6.5 + 4.1 * Math.exp(-(((s - COW_S) / 13) ** 2));

const lerpKeys = (keys, x) => {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) { const k = (x - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]), e = k * k * (3 - 2 * k); return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * e; }
  return keys[keys.length - 1][1];
};
/** How far land reaches to the left of the centre line at s (the sea starts there). */
export const landLeft = (s) => lerpKeys([[0, 24], [0.38, 21], [0.44, 78], [0.5, 96], [0.56, 190], [0.63, 520], [0.82, 520], [0.9, 190], [0.955, 44], [1, 24]], wrap(s) / L);
export const landRight = 19;

/** Is (x, z) inside the bay (the heart's interior)? */
export function inside(x, z) {
  let c = false;
  for (let i = 0, j = N - 1; i < N; j = i++) if ((Z[i] > z) !== (Z[j] > z) && x < ((X[j] - X[i]) * (z - Z[i])) / (Z[j] - Z[i]) + X[i]) c = !c;
  return c;
}
/** Nearest point on the road to (x, z): { s, d } with d positive to the right. Coarse then fine. */
export function nearest(x, z, out) {
  let best = 1e18, bi = 0;
  for (let i = 0; i < N; i += 6) { const q = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (q < best) { best = q; bi = i; } }
  for (let o = -6; o <= 6; o++) { const i = (bi + o + N) % N, q = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (q < best) { best = q; bi = i; } }
  out.s = (bi / N) * L; out.d = (x - X[bi]) * -TZ[bi] + (z - Z[bi]) * TX[bi]; out.r = Math.sqrt(best);
  return out;
}
/** The loop as an SVG path in a 100-unit box. src/world/map.js holds the result. */
export function svgPath(step = 12) {
  let d = '';
  for (let i = 0; i < N; i += step) d += `${d ? 'L' : 'M'}${(50 + X[i] * 0.178).toFixed(2)} ${(46 + Z[i] * 0.178).toFixed(2)}`;
  return d + 'Z';
}

// Water map: distance from the shore in metres (0 on land), and whether the water is inside the bay.
export const WATER = { size: 1600, cx: 60, cz: 20, res: 400, range: 96 };
export function waterMap() {
  const { size, cx, cz, res, range } = WATER, data = new Uint8Array(res * res * 4), q = {};
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const x = cx + ((i + 0.5) / res - 0.5) * size, z = cz + ((j + 0.5) / res - 0.5) * size;
    nearest(x, z, q);
    const inBay = q.d > 0 && q.r < 260 && inside(x, z);
    const shore = inBay ? q.r - landRight + 2 : Math.max(-landLeft(q.s) - q.d, q.d > 0 ? q.r - landRight : -1e9) ;
    const k = (j * res + i) * 4;
    data[k] = Math.max(0, Math.min(255, (shore / range) * 255)); data[k + 1] = inBay ? 255 : 0; data[k + 3] = 255;
  }
  return data;
}
