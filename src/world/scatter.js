// Instances placed along the road, of which only those near the visitor are submitted each frame.
import * as THREE from 'three';
import { L } from './route.js';

export class Scatter {
  /** @param parts [{ geometry, material, castShadow, layer }]  @param list [{ s, matrix, color? }] */
  constructor(parts, list, { cap = list.length } = {}) {
    this.list = list.sort((a, b) => a.s - b.s); this.a = this.b = NaN; this.group = new THREE.Group();
    this.meshes = parts.map((p) => {
      const m = new THREE.InstancedMesh(p.geometry, p.material, Math.max(1, Math.min(cap, list.length)));
      m.castShadow = !!p.castShadow; m.receiveShadow = p.receiveShadow ?? true; m.frustumCulled = false; m.layers.set(p.layer ?? 0);
      if (list[0]?.color) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3);
      this.group.add(m); return m;
    });
  }
  /** Show instances whose s lies in [a, b] (may run past either end of the loop). */
  window(a, b) {
    a = Math.floor(a / 12) * 12; b = Math.ceil(b / 12) * 12;
    if (a === this.a && b === this.b) return;
    this.a = a; this.b = b; let n = 0; const cap = this.meshes[0].instanceMatrix.count;
    for (const it of this.list) {
      if (!((it.s >= a && it.s <= b) || (it.s + L >= a && it.s + L <= b) || (it.s - L >= a && it.s - L <= b))) continue;
      if (n >= cap) break;
      for (const m of this.meshes) { it.matrix.toArray(m.instanceMatrix.array, n * 16); if (m.instanceColor) it.color.toArray(m.instanceColor.array, n * 3); }
      n++;
    }
    for (const m of this.meshes) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
}
/** Small seeded random, so the world is the same on every visit. */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
