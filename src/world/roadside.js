// Palms and street lamps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, U } from './air.js';
import { NOISE } from './glsl.js';
import { at, yaw, L, S, ROAD_Y } from './route.js';
import { Scatter, rng } from './scatter.js';
import { LAMP_GAP, G } from './ground.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
const place = (s, d, h, ry, k = 1, tilt = 0) => new THREE.Matrix4().compose(at(s, d, h, v).clone(), q.setFromEuler(e.set(tilt, ry, 0)).clone(), sc.set(k, k, k).clone());
const near = (a, b) => `DISSOLVE(smoothstep(${a.toFixed(1)},${b.toFixed(1)},length(vW-cameraPosition)))`; // metres from the lens: gone, all there
const inTunnel = (s, pad = 8) => s > S.tunnelIn - pad && s < S.tunnelOut + pad;

export function createPalms(gltf, quality) {
  const get = (n) => gltf.scene.getObjectByName(n);
  const sway = /* glsl */`{ vec3 ip=vec3(instanceMatrix[3]); float ph=ip.x*.13+ip.z*.17; float up=max(transformed.y,0.); float b=up*up*.0035*uWind; transformed.x+=b*(sin(uTime*.9+ph)+.6); transformed.z+=b*.6*sin(uTime*.7+ph*1.3); `;
  const bark = patch(new THREE.MeshStandardMaterial({ map: get('bark0').material.map, normalMap: get('bark0').material.normalMap, roughness: 0.95, vertexColors: true }), { vertex: sway + '}', fPars: 'uniform float uWet;', color: `diffuseColor.rgb*=.72; ${near(3, 8)}` });
  const leafMap = get('leaf0').material.map; leafMap.anisotropy = 4;
  const leaf = patch(new THREE.MeshStandardMaterial({ map: leafMap, side: THREE.DoubleSide, roughness: 0.5, alphaTest: 0.5, alphaToCoverage: quality.samples > 0 }), {
    uniforms: { uSunCol: U.uSunCol },
    vertex: sway + `float tip=length(transformed.xz); transformed.y+=sin(uTime*2.1+ph+tip*1.7+up)*.05*tip*uWind; transformed.x+=sin(uTime*1.7+up*2.+ph)*.03*tip*uWind; }`,
    fPars: 'uniform vec3 uSunCol;',
    // Sharpen the mip-mapped alpha so fronds stay full in the distance, and grade the leaf darker and drier.
    color: 'diffuseColor.a=clamp((diffuseColor.a-.35)/max(fwidth(diffuseColor.a),.0001)+.5,0.,1.); diffuseColor.rgb*=vec3(.62,.60,.40);' + near(3, 8),
    // Light through the leaf when the sun is behind it.
    emit: '{ vec3 vd=normalize(vW-cameraPosition); float t=pow(max(dot(vd,uSunDir),0.),3.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.1,1.0,.35)*uSunCol*t*.42; }',
  });
  const R = rng(7), lists = [[], []];
  const put = (s, d, big) => { if (inTunnel(s, 14) || (d < 0 && s > S.chai - 22 && s < S.chai + 16)) return; const t = big ? 0 : R() < 0.25 ? 1 : 0, k = (t ? 1.5 : 1.12) + R() * 0.42; lists[t].push({ s, matrix: place(s, d + (R() - 0.5) * 0.9, 0.12, R() * 6.28, k, (R() - 0.5) * 0.09) }); };
  for (let s = 6; s < S.tunnelIn - 16; s += 13) put(s + R() * 5, -11.9, false);
  for (let s = 12; s < S.tunnelIn - 16; s += 17) put(s + R() * 6, 12.1, false);
  for (let s = S.tunnelOut + 20; s < L - 4; s += 21) put(s + R() * 6, 12.1, true);
  for (let s = S.cityOut; s < L - 2; s += 12) put(s + R() * 4, -11.9, false);
  const scatters = [0, 1].map((t) => new Scatter([{ geometry: get('bark' + t).geometry, material: bark, castShadow: !quality.low }, { geometry: get('leaf' + t).geometry, material: leaf, castShadow: true, layer: quality.low ? 1 : 0 }], lists[t]));
  // The shadow of a frond needs the same cut-out as the frond.
  for (const x of scatters) { x.meshes[1].customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMap, alphaTest: 0.4, side: THREE.DoubleSide }); }
  // Positions are quantised and stored with a node transform: bake it into the geometry once.
  for (const n of ['bark0', 'leaf0', 'bark1', 'leaf1']) bake(get(n));
  return { group: new THREE.Group().add(...scatters.map((x) => x.group)), window: (a, b) => scatters.forEach((x) => x.window(a, b)), leaf, bark };
}
/** Apply a quantised mesh's node matrix to its vertices, as floats. */
export function bake(mesh) {
  if (mesh.userData.baked) return mesh.geometry; mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry, p = g.attributes.position, f = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); f[i * 3] = v.x; f[i * 3 + 1] = v.y; f[i * 3 + 2] = v.z; }
  g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.computeBoundingSphere(); mesh.userData.baked = true;
  return g;
}

export function createLamps() {
  // A tall tapered pole on the median with two curved arms.
  const pole = new THREE.CylinderGeometry(0.06, 0.13, 8.2, 8); pole.translate(0, 4.1, 0);
  const base = new THREE.CylinderGeometry(0.2, 0.26, 0.7, 8); base.translate(0, 0.55, 0);
  const arm = (k) => { const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 8, 0), new THREE.Vector3(0.7 * k, 9.1, 0), new THREE.Vector3(2.5 * k, 8.95, 0)); return new THREE.TubeGeometry(c, 8, 0.045, 6); };
  const head = (k) => { const h = new THREE.BoxGeometry(0.75, 0.1, 0.26); h.translate(2.65 * k, 8.92, 0); return h; };
  const strip = (g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  const metal = mergeGeometries([pole, base, arm(1), arm(-1), head(1), head(-1)].map(strip));
  const bulb = mergeGeometries([1, -1].map((k) => { const b = new THREE.BoxGeometry(0.62, 0.05, 0.2); b.translate(2.65 * k, 8.86, 0); return strip(b); }));
  // Glow: a soft cone of lit air under each head, plus a camera-facing halo made by bloom.
  const cone = mergeGeometries([1, -1].map((k) => { const c = new THREE.CylinderGeometry(0.22, 3.1, 8.4, 18, 1, true); c.translate(2.65 * k, 4.65, 0); return c; }));
  // On the tracking shot the camera rides outside the lamp-posts, then rises between them, and it swings past more at the end: whichever would cross the lens melts away.
  const keep = 'attribute float aS; uniform vec2 uCull; varying float vKeep; float kept(){ return uCull.y<.01?1.:smoothstep(uCull.y,uCull.y*2.2,abs(aS-uCull.x)); }';
  const mMetal = patch(new THREE.MeshStandardMaterial({ color: '#2a2d2c', metalness: 0.7, roughness: 0.5 }), { uniforms: G, vPars: keep, vertex: 'vKeep=kept();', fPars: 'varying float vKeep;', color: `DISSOLVE(vKeep) ${near(1.5, 5)}` });
  const on = /* glsl */`varying float vOn; uniform float uLampTo,uLampFrom,uLamp;`;
  const mBulb = new THREE.ShaderMaterial({
    uniforms: { ...U, ...G }, vertexShader: `${keep} ${on} varying vec3 vW; void main(){ vKeep=kept(); vOn=smoothstep(uLampTo+2.,uLampTo-2.,aS)*step(uLampFrom,aS)*uLamp; vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${NOISE} ${on} varying float vKeep; varying vec3 vW; uniform vec4 uScan; void main(){ DISSOLVE(vKeep) ${near(1.5, 5)} gl_FragColor=vec4(mix(vec3(.25,.25,.26),vec3(1.,.66,.32)*22.,vOn)*(1.-uScan.x),1.); }`,
  });
  const mCone = new THREE.ShaderMaterial({
    uniforms: { ...U, ...G }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `${keep} ${on} varying vec2 vC; varying vec3 vN,vP; void main(){ vKeep=kept(); vOn=smoothstep(uLampTo+2.,uLampTo-2.,aS)*step(uLampFrom,aS)*uLamp*vKeep; vC=uv; vec4 w=instanceMatrix*vec4(position,1.); vP=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${on} varying vec2 vC; varying vec3 vN,vP; uniform float uRain; uniform vec4 uScan; void main(){ vec3 V=normalize(cameraPosition-vP); float e=abs(dot(normalize(vN),V)); float a=pow(clamp(e,0.,1.),2.2)*pow(clamp(vC.y,0.,1.),2.4)*(.05+.05*uRain); gl_FragColor=vec4(vec3(1.,.62,.3)*a*vOn*1.6*(1.-uScan.x),1.); }`,
  });
  const list = [];
  for (let s = LAMP_GAP / 2; s < L; s += LAMP_GAP) if (!inTunnel(s, 6) && s > 50) list.push({ s, matrix: place(s, 0, 0.2, yaw(s)) }); // the first would stand in front of the menu
  const x = new Scatter([{ geometry: metal, material: mMetal, castShadow: true }, { geometry: bulb, material: mBulb, receiveShadow: false }, { geometry: cone, material: mCone, receiveShadow: false, layer: 1 }], list);
  // Give each instance its s so the lamps can come on one after another.
  const sAttr = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1);
  for (const m of x.meshes) m.geometry.setAttribute('aS', sAttr);
  const base_ = x.window.bind(x);
  x.window = (a, b) => { const pa = x.a, pb = x.b; base_(a, b); if (pa !== x.a || pb !== x.b) { let n = 0; for (const it of x.list) if ((it.s >= x.a && it.s <= x.b) || (it.s + L >= x.a && it.s + L <= x.b) || (it.s - L >= x.a && it.s - L <= x.b)) sAttr.array[n++] = it.s; sAttr.needsUpdate = true; } };
  return x;
}
