// The director's sheet: where the rickshaw is, where the camera is, and what time it is, for every
// point of the page. Keys are on `b`: the section number plus how far through that section we are.
import * as THREE from 'three';
import { at, frame, S, ROAD_Y, dodge } from './route.js';

/** Monotone cubic through (x, y) keys: passes through every key, never overshoots. */
function pchip(xs, ys) {
  const n = xs.length, h = [], m = [], t = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; m[i] = (ys[i + 1] - ys[i]) / h[i]; }
  t[0] = 0; t[n - 1] = 0;
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / m[i - 1] + (h[i] + 2 * h[i - 1]) / m[i]);
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const u = (x - xs[i]) / h[i], u2 = u * u, u3 = u2 * u;
    return ys[i] * (2 * u3 - 3 * u2 + 1) + h[i] * t[i] * (u3 - 2 * u2 + u) + ys[i + 1] * (-2 * u3 + 3 * u2) + h[i] * t[i + 1] * (u3 - u2);
  };
}

// s, d: the rickshaw, in metres along and across the road.
// th: camera angle round it in degrees (0 behind, 90 on its right, 180 in front). r, y: distance and height.
// lx, ly, lz: what the camera looks at, in metres right / up / ahead of the rickshaw.
// px, py: what lx and ly become on a tall phone screen.
// w: how far the camera has left the road for the fixed viewpoint [ax, ay, az] looking at [tx, ty, tz].
// L, R, T, B: how much to darken that side of the picture, so words can sit on it.
// ap: the lens aperture: how strongly what is nearer or farther than the subject is blurred (0: everything sharp).
// fx: how many metres beyond the rickshaw are also held sharp (signs behind it).
// A key only lists what changes; everything else carries on from the key before.
const T0 = S.tunnelIn, T1 = S.tunnelOut;
const SHEET = [
  // 0 arrival: golden hour
  [0.00, { px: 0.45, py: 1.45, s: 34, d: -6.5, th: -9, r: 7.6, y: 1.75, lx: -1.9, ly: 1.85, lz: 5, fov: 40, tod: 0, rain: 0, wet: 0.62, scan: 0, exp: 0.56, w: 0, ax: 30, ay: 12, az: 270, tx: 10, ty: 2, tz: 200, L: 0.05, R: 0, T: 0.12, B: 0.1, ap: 1.1, fx: 0 }],
  [0.45, { ap: 1.6, s: 54, th: -5, r: 7.2, y: 1.85, lx: -1.2, tod: 0.02 }],
  // 1 tracking shot, sea behind
  [1.00, { ap: 3.5, px: 0.2, py: 1.1, s: 144, th: 30, r: 7.6, y: 1.9, lx: -0.4, ly: 1.5, lz: 2, tod: 0.07, wet: 0.58, exp: 0.62, L: 0 }],
  [1.35, { px: 0.1, s: 224, th: 78, r: 8.8, y: 1.5, lx: 0.4, ly: 2.45, lz: 0.6, fov: 38, tod: 0.12, exp: 0.68, T: 0.3 }],
  [1.75, { s: 324, th: 92, r: 9.4, y: 1.6, lx: 0.6, ly: 2.5, lz: 0.4, tod: 0.18, exp: 0.74 }],
  // 2 the drone: lamps come on round the bay
  [2.05, { ap: 2, px: -1.5, py: 0.6, s: 392, th: 46, r: 13, y: 5, lx: 0, ly: 2, lz: 6, fov: 42, tod: 0.22, exp: 0.86, T: 0.1 }],
  [2.45, { px: 3, py: -5.4, s: 474, th: -3, r: 25, y: 13.5, lx: 8, ly: -1.5, lz: 32, fov: 46, tod: 0.27, exp: 1.1, L: 0.35 }],
  [2.80, { px: 1, py: -2.8, s: 572, th: -4, r: 18, y: 7.5, lx: 2, ly: 1, lz: 18, tod: 0.37, exp: 1.35, L: 0.2 }],
  // 3 the tunnel: lights out, what the machine sees, the cow, the decision
  [3.02, { ap: 1.5, px: 0.2, py: 0.4, s: T0 - 16, th: -2, r: 8.6, y: 2.7, lx: 0.3, ly: 1.7, lz: 7, fov: 48, tod: 0.5, exp: 1.35, L: 0.1, T: 0 }],
  [3.16, { py: -1.6, s: 690, scan: 0, exp: 1.2 }],
  [3.27, { ap: 0, py: -2.9, s: 706, scan: 1, r: 8, y: 2.9, exp: 1.0, tod: 0.6, rain: 0 }],
  [3.36, { px: -0.6, py: -1.8, s: 715, r: 2.6, y: 3.1, ly: 1.5, lz: 11, lx: -0.8 }],
  [3.44, { px: -1.3, py: -0.7, s: 719, r: -1.6, y: 1.65, ly: 1.2, lz: 10, lx: -2.3, fov: 44 }],
  [3.58, { s: 719.6, r: -1.5 }],
  [3.68, { px: -0.8, py: -1.9, s: 720, r: 6.4, y: 4.6, ly: 0.8, lz: 9, lx: -2.4, fov: 50 }],
  [3.80, { px: 0.2, py: -1.6, s: 742, th: 0, r: 8.6, y: 3.0, ly: 1.6, lz: 8, lx: -0.6, scan: 1, rain: 0 }],
  [3.92, { ap: 2, s: 818, scan: 0, rain: 0.2, tod: 0.8, wet: 0.9, exp: 1.2, L: 0, fov: 48 }],
  // 4 the night market, in the rain
  [4.06, { ap: 9, fx: 20, px: 0, py: -0.8, s: T1 + 14, d: -4.6, th: 0, r: 7.6, y: 2.2, lx: 0, ly: 2.2, lz: 9, fov: 46, rain: 1, wet: 1, tod: 0.86, B: 0.1 }],
  [4.20, { py: -1.3, s: 898, d: -4.2, r: 7.4, y: 2.1 }],
  [4.88, { s: 1070, th: 4, lx: 0.4, rain: 1 }],
  // 5 first stop
  [5.00, { ap: 2, fx: 0, px: 0, s: 1086, d: -5.2, th: 8, rain: 0.8, B: 0 }],
  [5.25, { ap: 1.2, px: -8.2, py: 4.6, s: 1127, d: -5.4, th: 9, r: 8.6, y: 2.1, lx: -4.6, ly: 5.6, lz: 15, fov: 48, rain: 0.55, R: 0.82, B: 0 }],
  [5.80, { px: -9.6, py: 5.2, s: 1139, th: 5, lx: -5.6, ly: 6.4 }],
  // 6 second stop: down at the kerb, looking up at the bridge
  [6.02, { px: -1, py: 2.6, s: 1190, th: 4, r: 8, y: 1.7, lx: -1, ly: 3, lz: 12, rain: 0.35, R: 0.2, wet: 0.95 }],
  [6.25, { px: -7.2, py: 5.0, s: 1227, th: 21, r: 8.8, y: 0.62, lx: -2.6, ly: 6.4, lz: 15, fov: 52, R: 0.82 }],
  [6.80, { px: -8.2, py: 5.8, s: 1240, th: 17, y: 0.7, lx: -3.2, ly: 7.2 }],
  // 7 third stop: up beside the billboard, the street below
  [7.02, { px: -1, py: 3.0, s: 1294, th: 4, r: 11, y: 5, lx: -1, ly: 3.4, lz: 14, fov: 46, rain: 0.1, R: 0.2 }],
  [7.25, { px: -14.5, py: 5.6, s: 1343, th: 3, r: 19, y: 8.6, lx: -5.6, ly: 5.4, lz: 18, fov: 46, rain: 0, R: 0.82 }],
  [7.80, { px: -16, py: 5.8, s: 1352, th: 0, r: 18, y: 9.2, lx: -6.4, ly: 5.6 }],
  // 8 chai
  [8.00, { ap: 4, px: 0, py: 1.6, s: 1396, th: 56, r: 9.5, y: 3.6, lx: 0, ly: 2, lz: 2.5, fov: 44, R: 0.1, wet: 0.9 }],
  [8.38, { px: -3.6, py: 1.3, s: S.chai, th: 189, r: 9.8, y: 1.9, lx: -0.7, ly: 1.7, lz: -0.5, fov: 42, tod: 0.97, L: 0.55, R: 0 }],
  [8.85, { px: -3.8, s: S.chai, th: 192, r: 10.2, y: 2.0, w: 0 }],
  // 9 up, and up, until you can see what you have been driving round
  [9.10, { ap: 2, w: 1, ax: 34, ay: 16, az: 284, tx: 6, ty: 2, tz: 190, L: 0.1, tod: 1 }],
  [9.40, { ap: 300, ax: 16, ay: 150, az: 420, tx: 0, ty: 0, tz: 70, L: 0 }],
  [9.78, { ap: 1100, ax: -46, ay: 440, az: 620, tx: -46, ty: 0, tz: 66, fov: 40, B: 0.25 }],
  [10.0, {}],
];
const cur = {}; const KEYS = SHEET.map(([b, k]) => ({ b, ...Object.assign(cur, k) }));
const xs = KEYS.map((k) => k.b);
export const track = Object.fromEntries(Object.keys(KEYS[0]).filter((c) => c !== 'b').map((c) => [c, pchip(xs, KEYS.map((k) => k[c]))]));
export const SECTIONS = 10;

const o = new THREE.Vector3(), p = new THREE.Vector3(), l = new THREE.Vector3(), f = {}, g = {};
/** Place the camera for `b`. `t` adds a slow hand-held drift; `pointer` a little parallax. */
export function aim(camera, b, aspect, t, pointer) {
  const K = (c) => track[c](b), s = K('s'), d = K('d') + dodge(s) + 6.5;
  at(s, d, 0, o); frame(s - 3, f); frame(s + 7, g);
  const tx = f.tx + g.tx, tz = f.tz + g.tz, n = Math.hypot(tx, tz), Tx = tx / n, Tz = tz / n, Rx = -Tz, Rz = Tx;
  // A tall screen sees less to the sides: step back and centre the subject.
  const tall = THREE.MathUtils.clamp((1.5 - aspect) / 0.95, 0, 1), th = (K('th') * Math.PI) / 180, r = K('r') * (1 + tall * (0.12 + 0.5 * Math.sin(th) ** 2));
  const bx = -Math.cos(th) * r, rx = Math.sin(th) * r, lx = K('lx') + (K('px') - K('lx')) * tall, lz = K('lz');
  p.set(o.x + Tx * bx + Rx * rx, ROAD_Y + K('y') * (1 + 0.1 * tall), o.z + Tz * bx + Rz * rx);
  l.set(o.x + Tx * lz + Rx * lx, ROAD_Y + K('ly') + (K('py') - K('ly')) * tall, o.z + Tz * lz + Rz * lx);
  if (pointer) { p.x += Rx * pointer.x * 0.28; p.z += Rz * pointer.x * 0.28; p.y += pointer.y * 0.16; }
  const w = K('w');
  o.y += 1.1; let focus = p.distanceTo(o); // the lens holds the rickshaw sharp
  if (w > 0.0001) {
    const e = w * w * (3 - 2 * w), far = 1 + 0.62 * tall;
    a_.set(K('ax') * far, K('ay') * far, K('tz') + (K('az') - K('tz')) * far); t_.set(K('tx'), K('ty'), K('tz'));
    p.lerp(a_, e); l.lerp(t_, e); focus += (p.distanceTo(l) - focus) * e; // ...until it is a drone, which holds the bay
  }
  p.x += Math.sin(t * 0.43) * 0.035; p.y += Math.sin(t * 0.61 + 1) * 0.025;
  camera.position.copy(p); camera.lookAt(l);
  const fov = K('fov') * (1 + 0.32 * tall);
  if (Math.abs(fov - camera.fov) > 0.001 || aspect !== camera.aspect) { camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix(); }
  camera.updateMatrixWorld();
  return { s, d, focus, far: focus + K('fx') * (1 - (w > 0 ? 1 : 0)) };
}
const a_ = new THREE.Vector3(), t_ = new THREE.Vector3();
