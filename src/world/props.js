// Things standing about: scooters parked along the kerb, ice-cream carts on the sea wall, a roadside shrine.
import * as THREE from 'three';
import { patch } from './air.js';
import { S, L } from './route.js';
import { stand } from './build.js';
import { rng, Scatter } from './scatter.js';

/** One instanced mesh per part of a model, every part sharing the same list of places, only those near the camera drawn. */
function place(gltf, list, { cast = false, layer = 1, emit = 0.6, scale = 1, glow = 0.12 } = {}) {
  const parts = [], defs = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh) parts.push(o); });
  for (const o of parts) {
    // The files are packed (quantised); unpack to plain floats before moving anything, or it is squashed to nothing.
    const g = o.geometry.clone(), src = o.material;
    for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k]; if (a && (a.normalized || !(a.array instanceof Float32Array))) { const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize)); } }
    g.applyMatrix4(o.matrixWorld); g.scale(scale, scale, scale); g.computeBoundingSphere();
    const m = patch(new THREE.MeshStandardMaterial({
      map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, emissiveMap: src.emissiveMap,
      emissive: src.emissiveMap ? new THREE.Color(1, 1, 1) : new THREE.Color(0, 0, 0), emissiveIntensity: emit,
      color: src.color, roughness: src.roughness ?? 0.8, metalness: src.metalness ?? 0, alphaTest: src.alphaTest || 0, side: src.side,
    }), { fPars: 'uniform float uNight;', emit: `totalEmissiveRadiance*=uNight*2.+.15; totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.58,.3)*uNight*${glow.toFixed(2)};` });
    defs.push({ geometry: g, material: m, castShadow: cast, layer });
  }
  return new Scatter(defs, list.map((q) => ({ s: q.s, matrix: q.m })));
}

export function createProps(models, quality) {
  const group = new THREE.Group(), R = rng(97), layer = quality.low ? 1 : 0;
  // Scooters and bikes nose-in to the kerb in front of the shops, in twos and threes and sixes.
  const scoot = [];
  for (let s = S.bazaarIn + 4; s < S.cityOut - 10; s += 7 + R() * 16) {
    const n = 1 + Math.floor(R() * (R() < 0.3 ? 6 : 3));
    for (let k = 0; k < n; k++) scoot.push({ s: s + k * 0.95, m: stand(s + k * 0.95, -10.35 - R() * 0.25, 0.17, -1, -0.5 + (R() - 0.5) * 0.25) });
  }
  for (let s = 60; s < S.tunnelIn - 60; s += 40 + R() * 60) for (let k = 0; k < 1 + Math.floor(R() * 2); k++) scoot.push({ s: s + k, m: stand(s + k * 1.0, 10.3 + R() * 0.2, 0.17, 1, 0.5 + (R() - 0.5) * 0.25) });
  const sets = [];
  if (models.scooter) sets.push(place(models.scooter, scoot, { scale: 0.0088 })); // the files are in centimetres

  // Ice-cream carts on the sea wall, lit with little bulbs once it is dark.
  const carts = [[150, -12.2, 1.3], [380, -12.4, 1.6], [560, 12.0, -1.5], [S.bazaarIn + 40, -11.6, 1.5], [S.cityOut - 30, -11.8, 1.8]].map(([s, d, t]) => ({ s, m: stand(s, d, 0.18, d < 0 ? -1 : 1, t) }));
  if (models.thela) sets.push(place(models.thela, carts.map((q) => ({ s: q.s, m: q.m.multiply(new THREE.Matrix4().makeTranslation(0, 0.09, 0)) })), { layer, cast: true, emit: 1, scale: 0.01 }));

  // A wayside shrine: one where the market begins, one in the city.
  const shrines = [[S.bazaarIn + 2, -12.9, 0], [S.stop2 - 22, -12.6, 0.3]].map(([s, d, t]) => ({ s, m: stand(s, d, 0.18, -1, t) }));
  if (models.shrine) sets.push(place(models.shrine, shrines, { layer, cast: true, emit: 0, scale: 0.013, glow: 0.9 })); // lit by its oil lamps

  for (const x of sets) group.add(x.group);
  return { group, window: (a, b) => sets.forEach((x) => x.window(a, b)) };
}
