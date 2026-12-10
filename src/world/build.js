// Small helpers for building things in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { frame, ROAD_Y } from './route.js';

/** A coloured box, tagged with a "kind" that materials can read (0 = plain). */
export function box(w, h, d, x, y, z, color = '#ffffff', kind = 0, rot = null) {
  const g = new THREE.BoxGeometry(w, h, d); if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(x, y, z);
  return tint(g, color, kind);
}
export function tint(g, color = '#ffffff', kind = 0) {
  const n = g.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(n * 3), k = new Float32Array(n).fill(kind);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('kind', new THREE.BufferAttribute(k, 1));
  return g.index ? g.toNonIndexed() : g;
}
export const cyl = (r0, r1, h, x, y, z, color, kind = 0, seg = 8, rot = null) => { const g = new THREE.CylinderGeometry(r0, r1, h, seg); if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(x, y, z); return tint(g, color, kind); };
export const join = (list) => mergeGeometries(list, false);

const f = {}, X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(), P = new THREE.Vector3();
/** Matrix for something standing at (s, d, h) whose local +Z faces `turn` radians from "straight across to the other side".
 *  side -1 stands on the left and faces right; side +1 stands on the right and faces left. */
export function stand(s, d, h, side, turn = 0, out = new THREE.Matrix4()) {
  frame(s, f);
  const rx = -f.tz, rz = f.tx, sx = -side;
  Z.set(rx * sx, 0, rz * sx); if (turn) Z.applyAxisAngle(Y, turn);
  X.crossVectors(Y, Z); P.set(f.x + rx * d, ROAD_Y + h, f.z + rz * d);
  return out.makeBasis(X, Y, Z).setPosition(P);
}
/** Local offset (and optional scale) inside a standing frame. */
export const inside_ = (m, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().copy(m).multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeScale(sx, sy, sz));

export function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
/** InstancedMesh from a list of { m, c?, uv? }; uv is [u0, v0, du, dv] into an atlas. */
export function instanced(geo, mat, list, { cast = false, receive = true, layer = 0, color = false, uv = false } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); mesh.count = list.length; mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.layers.set(layer);
  const c = new THREE.Color(), uvA = uv ? new Float32Array(list.length * 4) : null;
  list.forEach((it, i) => { mesh.setMatrixAt(i, it.m); if (color) mesh.setColorAt(i, it.c?.isColor ? it.c : c.set(it.c ?? '#ffffff')); if (uv) uvA.set(it.uv, i * 4); });
  if (uv) mesh.geometry.setAttribute('aUv', new THREE.InstancedBufferAttribute(uvA, 4));
  mesh.computeBoundingSphere();
  return mesh;
}
