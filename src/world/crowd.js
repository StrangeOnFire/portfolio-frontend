// People: strolling the sea front at sunset, browsing the night market, waiting at the chai stall. And the dogs.
// Each body is one of a few Microsoft Rocketbox avatars (MIT). Their walk and idle animations are played once,
// when the world loads, and every pose is written into a texture; after that hundreds of people are drawn in a
// handful of draw calls, each reading its own moment of the walk from that texture.
import * as THREE from 'three';
import { AnimationMixer, DataUtils } from 'three';
import { patch } from './air.js';
import { at, yaw, L, S } from './route.js';
import { rng } from './scatter.js';

const FRAMES = { walk: 20, idle: 24 }; // poses kept from each clip
const W = 2048; // texture width; a pose of a body may take several rows

const breathe = () => new Promise((r) => setTimeout(r, 0)); // let the page draw a frame between pieces of work

/** Play each clip of a skinned glTF and record every pose. `names` says which clip is the walk and which the idle. */
async function bakeAvatar(gltf, names = { walk: 'walk', idle: 'idle' }) {
  const meshes = []; gltf.scene.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  gltf.scene.updateMatrixWorld(true);
  // One vertex list for the whole body, keeping each part's material as a group.
  let n = 0; const parts = meshes.map((m) => { const p = { m, first: n, count: m.geometry.attributes.position.count }; n += p.count; return p; });
  const rows = Math.ceil(n / W), clips = {}, mixer = new AnimationMixer(gltf.scene);
  const total = Object.values(FRAMES).reduce((a, b) => a + b, 0) * rows;
  const pos = new Uint16Array(W * total * 4), nor = new Uint16Array(W * total * 4);
  const v = new THREE.Vector3(), bp = new THREE.Vector3(), nv = new THREE.Vector3(), si = new THREE.Vector4(), sw = new THREE.Vector4(); let M = new THREE.Matrix4(); const N3 = new THREE.Matrix3(), acc = new THREE.Vector3(), tmp = new THREE.Vector3(), B3 = new THREE.Matrix3();
  let row = 0, top = 0;
  for (const [name, F] of Object.entries(FRAMES)) {
    const clip = gltf.animations.find((c) => c.name === names[name]); if (!clip) continue;
    mixer.stopAllAction(); const act = mixer.clipAction(clip); act.play();
    clips[name] = { row, frames: F, duration: clip.duration };
    for (let f = 0; f < F; f++, row += rows) {
      mixer.setTime((f / F) * clip.duration); gltf.scene.updateMatrixWorld(true);
      for (const { m, first, count } of parts) {
        const g = m.geometry, sk = m.skeleton; N3.getNormalMatrix(m.matrixWorld); B3.setFromMatrix4(m.bindMatrix);
        // Each bone's matrix once per pose, then every vertex is a weighted sum of four of them (as three's skinning does).
        const bm = sk.bones.map((bone, b) => new THREE.Matrix4().multiplyMatrices(bone.matrixWorld, sk.boneInverses[b]));
        for (let i = 0; i < count; i++) {
          si.fromBufferAttribute(g.attributes.skinIndex, i); sw.fromBufferAttribute(g.attributes.skinWeight, i);
          bp.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m.bindMatrix); nv.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(B3);
          v.set(0, 0, 0); acc.set(0, 0, 0);
          for (let k = 0; k < 4; k++) { const w = sw.getComponent(k); if (!w) continue; M = bm[si.getComponent(k)]; v.addScaledVector(tmp.copy(bp).applyMatrix4(M), w); acc.addScaledVector(tmp.copy(nv).transformDirection(M), w); }
          v.applyMatrix4(m.bindMatrixInverse).applyMatrix4(m.matrixWorld);
          acc.transformDirection(m.bindMatrixInverse).applyMatrix3(N3).normalize();
          const j = first + i, o = ((row + Math.floor(j / W)) * W + (j % W)) * 4;
          pos[o] = DataUtils.toHalfFloat(v.x); pos[o + 1] = DataUtils.toHalfFloat(v.y); pos[o + 2] = DataUtils.toHalfFloat(v.z);
          nor[o] = DataUtils.toHalfFloat(acc.x); nor[o + 1] = DataUtils.toHalfFloat(acc.y); nor[o + 2] = DataUtils.toHalfFloat(acc.z);
          if (v.y > top) top = v.y;
        }
      }
      if (f % 6 === 5) await breathe();
    }
  }
  const tex = (a) => { const t = new THREE.DataTexture(a, W, total, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
  // A plain mesh of the whole body, each vertex knowing its number, each part its own material.
  const geos = parts.map(({ m, first, count }) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', m.geometry.attributes.position); g.setAttribute('normal', m.geometry.attributes.normal); g.setAttribute('uv', m.geometry.attributes.uv);
    const id = new Float32Array(count); for (let i = 0; i < count; i++) id[i] = first + i; g.setAttribute('aV', new THREE.BufferAttribute(id, 1)); g.setIndex(m.geometry.index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.2); return { g, mat: m.material };
  });
  return { geos, tPos: tex(pos), tNor: tex(nor), rows, clips, top };
}

const VAT = /* glsl */`
uniform sampler2D tPos,tNor; uniform float uRows; attribute float aV; attribute vec4 aA; attribute vec4 aB;
vec3 vatP_, vatN_;
ivec2 vatAt(float row){ return ivec2(int(mod(aV,${W}.)), int(row+floor(aV/${W}.))); }
void vatPose(){ // aA: first row, frames, phase, rate;  aB.x: seconds of the clip
  float f=fract(uTime*aA.w/aB.x+aA.z)*aA.y, f0=floor(f), f1=mod(f0+1.,aA.y), k=f-f0;
  ivec2 a=vatAt(aA.x+f0*uRows), b=vatAt(aA.x+f1*uRows);
  vatP_=mix(texelFetch(tPos,a,0).xyz,texelFetch(tPos,b,0).xyz,k); vatN_=normalize(mix(texelFetch(tNor,a,0).xyz,texelFetch(tNor,b,0).xyz,k)); }
`;

/**
 * @param quality the tier, @param R seeded random. Bodies arrive later through load(); until then there is nobody.
 */
export function createCrowd(quality) {
  const group = new THREE.Group(), R = rng(61), people = [], kinds = [];
  const many = quality.low ? (quality.name === 'low' ? 60 : 100) : 230;
  // Where people are, and what they are doing: [from s, to s, across from, across to, walking?, how many per 100 m]
  const zones = [
    [22, S.tunnelIn - 40, -13.9, -10.0, 0.86, 9], // the promenade on the sea wall
    [22, S.tunnelIn - 40, 9.8, 13.3, 0.8, 4],
    [S.bazaarIn - 6, S.bazaarOut + 4, -13.4, -9.9, 0.7, 26], // the market pavement, in front of the shops
    [S.bazaarIn, S.bazaarOut, 0.6, 8.4, 0.45, 22], // among the stalls on the closed carriageway
    [S.bazaarOut, S.cityOut, -13.4, -9.9, 0.85, 9],
    [S.tunnelOut + 8, S.bazaarIn - 6, -13.4, -9.9, 0.9, 6],
  ];
  const weight = zones.reduce((a, z) => a + ((z[1] - z[0]) * z[5]) / 100, 0);
  for (const [a, b, d0, d1, walking, per] of zones) {
    const count = Math.round((many * ((b - a) * per) / 100) / weight);
    for (let i = 0; i < count; i++) {
      const walk = R() < walking;
      people.push({ a, b, s0: a + R() * (b - a), d: d0 + R() * (d1 - d0), dir: R() < 0.5 ? 1 : -1, walk, kind: Math.floor(R() * 5), phase: R(), pace: 0.88 + R() * 0.24, turn: (R() - 0.5) * 2.4 });
    }
  }
  // Street dogs: asleep on the pavement mostly, a few trotting about.
  for (const [a, b, d0, d1, n, walking] of [[30, S.tunnelIn - 40, -13.6, -10.2, 6, 0.15], [S.bazaarIn, S.bazaarOut, -13.2, -10.2, 6, 0.35], [S.bazaarOut, S.cityOut, -13.2, -10.4, 4, 0.2]])
    for (let i = 0; i < (quality.name === 'low' ? Math.ceil(n / 2) : n); i++) people.push({ a, b, s0: a + R() * (b - a), d: d0 + R() * (d1 - d0), dir: R() < 0.5 ? 1 : -1, walk: R() < walking, dog: true, phase: R(), pace: 1, turn: R() * 6.28 });
  // Customers at the chai stall, and a couple on the bench.
  for (const [ds, d, turn] of [[-6.6, -10.6, 2.4], [-4.0, -10.3, 3.4], [-2.6, -10.9, 3.9], [-8.2, -11.2, 1.7]]) people.push({ a: 0, b: L, s0: S.chai + ds, d, dir: 1, walk: false, kind: people.length % 5, phase: R(), pace: 1, turn });

  let ready = false, dogKind = -1, humans = 1; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), U_ = { uTime: { value: 0 } };
  return {
    group, people,
    get ready() { return ready; },
    /** Fetch and bake the bodies. `urls` in a fixed order; a tier may pass fewer. */
    async load(loader, urls, shadows, dogUrl) {
      const glbs = await Promise.all([...urls, ...(dogUrl ? [dogUrl] : [])].map((u) => loader.loadAsync(u)));
      for (const [gi, gltf] of glbs.entries()) {
        const dog = dogUrl && gi === glbs.length - 1, b = await bakeAvatar(gltf, dog ? { walk: 'walk', idle: 'lie' } : undefined), meshes = [];
        if (dog) dogKind = kinds.length;
        const aA = new THREE.InstancedBufferAttribute(new Float32Array(many * 4 + 16), 4), aB = new THREE.InstancedBufferAttribute(new Float32Array(many * 4 + 16), 4);
        for (const { g, mat } of b.geos) {
          g.setAttribute('aA', aA); g.setAttribute('aB', aB);
          const src = Array.isArray(mat) ? mat[0] : mat, cut = src.alphaTest > 0 || src.transparent;
          const uni = { tPos: { value: b.tPos }, tNor: { value: b.tNor }, uRows: { value: b.rows } };
          const m = patch(new THREE.MeshStandardMaterial({ map: src.map, color: src.color, roughness: 0.8, metalness: 0, alphaTest: cut ? 0.5 : 0, side: cut ? THREE.DoubleSide : THREE.FrontSide }), {
            uniforms: uni, vPars: VAT, vNormal: 'vatPose(); objectNormal=vatN_;', vertex: 'transformed=vatP_;',
            fPars: 'uniform float uNight;', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.6,.34)*uNight*.16;', // the street's own glow
          });
          const im = new THREE.InstancedMesh(g, m, many); im.count = 0; im.frustumCulled = false; im.layers.set(1); // not in the wet road's mirror: twice the cost for a blur
          if (shadows) {
            im.castShadow = true;
            const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uni, { uTime: U_.uTime }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;\n${VAT}`).replace('#include <begin_vertex>', 'vatPose(); vec3 transformed=vatP_;'); };
            im.customDepthMaterial = dm;
          }
          group.add(im); meshes.push(im);
        }
        kinds.push({ meshes, aA, aB, clips: b.clips, dog });
      }
      humans = kinds.filter((k) => !k.dog).length; ready = true; return group;
    },
    /** Put the people near `s` (from `back` metres behind to `ahead` in front) in place for time t. */
    update(t, s, back = 60, ahead = 220) {
      U_.uTime.value = t;
      if (!ready) return;
      const n = kinds.map(() => 0);
      for (const h of people) {
        if (h.dog && dogKind < 0) continue;
        const ki = h.dog ? dogKind : h.kind % humans, k = kinds[ki], c = k.clips[h.walk ? 'walk' : 'idle'] ?? k.clips.walk;
        let ps = h.s0; if (h.walk) { const len = h.b - h.a; ps = h.a + ((((h.s0 - h.a + h.dir * t * (h.dog ? 1.6 : 1.15) * h.pace) % len) + len) % len); }
        let ds = ps - s; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L;
        if (ds < -back || ds > ahead) continue;
        const i = n[ki]++; if (i >= many) continue;
        at(ps, h.d, Math.abs(h.d) > 9.4 ? 0.18 : 0, p); e.set(0, yaw(ps) + (h.walk ? (h.dir > 0 ? Math.PI : 0) : h.turn), 0); q.setFromEuler(e);
        m4.compose(p, q, one.setScalar(0.96 + (h.phase - 0.5) * 0.12)); for (const im of k.meshes) im.setMatrixAt(i, m4);
        k.aA.setXYZW(i, c.row, c.frames, h.phase, h.walk ? h.pace : 1); k.aB.setX(i, c.duration);
      }
      kinds.forEach((k, j) => { for (const im of k.meshes) { im.count = Math.min(n[j], many); im.instanceMatrix.needsUpdate = true; } k.aA.needsUpdate = k.aB.needsUpdate = true; });
    },
  };
}
