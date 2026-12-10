// The tunnel under the headland, where the lights fail and the machine shows what it sees. And the cow.
import * as THREE from 'three';
import { patch, U } from './air.js';
import { NOISE, AIR_PARS } from './glsl.js';
import { ribbon } from './ground.js';
import { at, L, S, yaw, frame, COW_S, dodge } from './route.js';
import { box, instanced, join, stand, inside_, canvas } from './build.js';
import { bake } from './roadside.js';
import { rng } from './scatter.js';

export function createTunnel(tex, models, fonts, quality) {
  const group = new THREE.Group(), R = rng(5), T0 = S.tunnelIn, T1 = S.tunnelOut;
  // ---- lining
  const W = 11, prof = [[W, 0.15], [W, 3.0]];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; prof.push([Math.cos(a) * W, 3.0 + Math.sin(a) * 4.6]); }
  prof.push([-W, 3.0], [-W, 0.15]);
  const t = (k, m) => { const x = tex[k]; return x; };
  const uDead = { value: 0 };
  const lining = patch(new THREE.MeshStandardMaterial({ map: t('concrete_c'), normalMap: t('concrete_n'), color: '#a39a8c', roughness: 0.8, side: THREE.DoubleSide }), {
    uniforms: { uDead }, vPars: 'varying vec2 vR;', vertex: 'vR=uv;', fPars: 'varying vec2 vR; uniform float uDead;',
    color: 'diffuseColor.rgb*=.45+.75*fbm(vec2(vR.x*.5,vR.y*.12)); diffuseColor.rgb*=mix(1.,.5,smoothstep(.06,.02,abs(fract(vR.y/6.)-.5)-.0)*.0); { float j=fract(vR.y/6.); diffuseColor.rgb*=mix(.55,1.,smoothstep(0.,.012,j)*smoothstep(1.,.988,j)); float band=smoothstep(1.35,1.3,vW.y-3.6)*smoothstep(.2,.25,vW.y-3.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.36,.04)*(step(.5,fract(vR.y*.5+vW.y*.4))*.9+.06),band*.75); }',
    // Sodium lamps overhead, worked out rather than lit.
    emit: '{ float q=(fract(vR.y/12.)-.5)*12.; float l=exp(-q*q/9.)*smoothstep(2.5,7.5,vW.y-3.6+1.)*(1.-uDead); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.58,.22)*(l*3.2+.10*(1.-uDead)); }',
  });
  const inner = new THREE.Mesh(ribbon(prof, T0, T1, 2), lining); inner.receiveShadow = true; inner.frustumCulled = false; group.add(inner);
  const shell = new THREE.Mesh(ribbon(prof.map(([d, h]) => [d * 1.06, h + 0.5]), T0, T1, 4), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })); shell.material = patch(new THREE.MeshStandardMaterial({ color: '#4b463f', roughness: 1, side: THREE.DoubleSide })); shell.castShadow = true; shell.frustumCulled = false; group.add(shell);
  // pavements inside
  const pave = new THREE.Mesh(ribbon([[-W, 0.16], [-9.2, 0.16], [-9.2, 0]], T0, T1, 3), lining), pave2 = new THREE.Mesh(ribbon([[9.2, 0], [9.2, 0.16], [W, 0.16]], T0, T1, 3), lining); for (const m of [pave, pave2]) { m.frustumCulled = false; group.add(m); }
  // ---- lamps
  const lamp = box(0.5, 0.12, 2.2, 0, 0, 0), list = [];
  for (let s = T0 + 6; s < T1; s += 12) for (const d of [-3.4, 3.4]) { const m = stand(s, d, 7.25, -1); m.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); list.push({ m }); }
  const lampMat = new THREE.ShaderMaterial({ uniforms: { ...U, uDead }, vertexShader: 'varying vec3 vW; void main(){ vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `${NOISE}${AIR_PARS} varying vec3 vW; uniform float uDead; void main(){ gl_FragColor=vec4(machineVision(mix(vec3(1.,.6,.24)*14.,vec3(.10,.10,.09),uDead),vW),1.); }` });
  const lamps = instanced(lamp, lampMat, list); lamps.frustumCulled = false; group.add(lamps);

  // ---- portals: a concrete face with the arch cut out
  const face = new THREE.Shape(); face.moveTo(-27, -3); face.lineTo(27, -3); face.lineTo(27, 10.5); face.lineTo(17, 12.6); face.lineTo(-17, 12.6); face.lineTo(-27, 10.5); face.closePath();
  const hole = new THREE.Path(); hole.moveTo(-W, -3); hole.lineTo(-W, 3); hole.absellipse(0, 3, W, 4.6, Math.PI, 0, true); hole.lineTo(W, -3); hole.closePath(); face.holes.push(hole);
  const faceGeo = new THREE.ExtrudeGeometry(face, { depth: 1.2, bevelEnabled: false, curveSegments: 18 });
  const faceMat = patch(new THREE.MeshStandardMaterial({ map: t('concrete_c'), normalMap: t('concrete_n'), color: '#9a9184', roughness: 0.85 }), { color: '{ float st=fbm(vec2(vW.x*.6+vW.z*.6,vW.y*.12)); diffuseColor.rgb*=.4+.8*st; }' });
  for (const [s, flip] of [[T0, 0], [T1, Math.PI]]) { const m = new THREE.Mesh(faceGeo, faceMat); m.applyMatrix4(stand(s, 0, 0, -1)); m.matrixAutoUpdate = false; const M = stand(s, 0, 0, -1).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2 + flip)); m.matrix.copy(M); m.castShadow = m.receiveShadow = true; group.add(m); }

  // ---- highway signs over the road
  const sign = (a, b) => canvas(1024, 300, (x, w, h) => { x.fillStyle = '#0d5a3c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#f2f5f0'; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28); x.fillStyle = '#f2f5f0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 120px ${fonts.display}`; x.fillText(a, w * 0.5, h * 0.42); x.font = `600 58px ${fonts.body}`; x.fillText(b, w * 0.5, h * 0.78); });
  const gantry = (s, texture) => {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(stand(s, 0, 0, -1).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
    const steel = patch(new THREE.MeshStandardMaterial({ color: '#8b9092', metalness: 0.8, roughness: 0.45 }));
    const parts = [box(0.3, 7.4, 0.3, -10, 3.7, 0), box(0.3, 7.4, 0.3, 10, 3.7, 0), box(20.3, 0.22, 0.22, 0, 7.3, 0), box(20.3, 0.22, 0.22, 0, 6.3, 0)]; for (let i = -9; i < 10; i += 1.5) parts.push(box(0.08, 1.25, 0.08, i, 6.8, 0, '#fff', 0, [0, 0, (Math.round(i / 1.5) % 2 ? 1 : -1) * 0.9]));
    const frameM = new THREE.Mesh(join(parts), steel); frameM.castShadow = true; g.add(frameM);
    const m = patch(new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 0.6 })); const p = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 2.75), m); p.position.set(-4.9, 6.9, 0.2); g.add(p);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 2.75), steel); back.position.set(-4.9, 6.9, 0.16); back.rotation.y = Math.PI; g.add(back);
    group.add(g); return g;
  };
  gantry(T0 - 34, sign('ACTION  ↑', 'You are leaving DATA'));

  // ---- cliffs, from a scanned rock face
  const rock = models.cliff.scene.getObjectByName('hi'), lo = models.cliff.scene.getObjectByName('lo');
  const rm = patch(new THREE.MeshStandardMaterial({ map: rock.material.map, normalMap: rock.material.normalMap, roughness: 0.95, side: THREE.DoubleSide, color: '#8f8579' }));
  const gh = bake(rock), gl = bake(lo), M = new THREE.Matrix4(), put = (arr, s, d, h, ry, k, ky = k) => { const m = stand(s, d, h, -1); m.multiply(new THREE.Matrix4().makeRotationY(ry)).multiply(M.makeScale(k, ky, k)); arr.push({ m }); };
  const A = [], B = [];
  // around each portal, facing the traffic
  for (const [s, dir] of [[T0, -1], [T1, 1]]) { const turn = dir < 0 ? -Math.PI / 2 : Math.PI / 2;
    for (const [ds, d, h, k, r] of [[2, -19, -3, 1.5, 0.35], [4, -31, -5, 2.1, 0.1], [3, 20, -3, 1.45, -0.3], [5, 32, -5, 1.9, -0.1], [9, -10, 7, 1.7, 0.1], [9, 9, 7.2, 1.6, -0.15], [14, -22, 8, 2.1, 0.2], [13, 20, 8, 1.9, -0.2]]) put(A, s - dir * ds, d, h, turn + r * dir, k, k * 0.9);
  }
  for (let s = T0 + 18; s < T1 - 14; s += 17) { put(B, s, -14 - R() * 6, 3 + R() * 3, (R() - 0.5), 2 + R() * 0.8); put(B, s + 6, 15 + R() * 3, -6, Math.PI + (R() - 0.5) * 0.6, 2.1 + R() * 0.6); put(B, s + 3, (R() - 0.5) * 14, 7 + R() * 2, R() * 6, 1.6 + R()); }
  for (const [geo, arr, cast] of [[quality.low ? gl : gh, A, !quality.low], [gl, B, false]]) { const m = instanced(geo, rm, arr, { cast }); m.frustumCulled = false; group.add(m); }

  // ---- the cow
  const cg = bake(models.zebu.scene.getObjectByName('zebu')); cg.computeBoundingBox(); const c = cg.boundingBox.getCenter(new THREE.Vector3()); cg.translate(-c.x, -cg.boundingBox.min.y, -c.z);
  const cow = new THREE.Mesh(cg, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), { pre: '#define SCAN_HOT\n' }));
  const p = new THREE.Vector3(); at(COW_S, -5.6, 0, p); cow.position.copy(p); cow.rotation.y = yaw(COW_S) + 1.15; cow.castShadow = true; cow.scale.setScalar(1.02); group.add(cow);

  // The route it decides on: a ribbon of light that bends round the cow.
  const pos = [], uv = [], idx = [], f = {}, N = 90, s0 = COW_S - 34, s1 = COW_S + 34;
  for (let i = 0; i <= N; i++) { const k = i / N, s = s0 + (s1 - s0) * k, d = dodge(s); for (const e of [-0.55, 0.55]) { at(s, d + e, 0.035, p); pos.push(p.x, p.y, p.z); uv.push(e > 0 ? 1 : 0, k); } if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); pg.setIndex(idx);
  const uPath = { value: 0 }, uPathOn = { value: 0 }, uFrom = { value: 0 };
  const path = new THREE.Mesh(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uPath, uPathOn, uFrom }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float uTime,uPath,uPathOn,uFrom; void main(){ float e=smoothstep(.0,.06,v.x)*smoothstep(1.,.94,v.x); float edge=1.-smoothstep(.0,.16,min(v.x,1.-v.x)); float ch=abs(v.x-.5)*.5; float a=smoothstep(.5,.35,abs(fract(v.y*26.-uTime*1.6+ch*1.6)-.5)*1.7); float on=smoothstep(uPath,uPath-.04,v.y)*smoothstep(uFrom,uFrom+.06,v.y); gl_FragColor=vec4(vec3(.82,1.,.22)*(edge*.9+a*.28+.05)*e*on*uPathOn,1.); }' }));
  path.frustumCulled = false; path.layers.set(1); path.renderOrder = 3; group.add(path);

  return { group, cow, uDead, uPath, uPathOn, /** start of the drawn line, for a rickshaw at s */ from(s) { uFrom.value = (s + 1.6 - s0) / (s1 - s0); } };
}
