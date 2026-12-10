// The last stop: a chai stall on the sea wall.
import * as THREE from 'three';
import { patch, U } from './air.js';
import { at, S, yaw } from './route.js';
import { box, cyl, join, stand, inside_, canvas, instanced, tint } from './build.js';
import { bake } from './roadside.js';
import { rng } from './scatter.js';

export function createChai(tex, models, fonts) {
  const group = new THREE.Group(), R = rng(9), lights = [], v = new THREE.Vector3();
  const M = stand(S.chai - 5.2, -12.2, 0.18, -1, 0.95), parts = [], wood = '#5a3f28', dark = '#33261a';
  // frame, counter, shelves
  for (const [x, z, h] of [[-2.1, 1.25, 2.75], [2.1, 1.25, 2.75], [-2.1, -1.3, 2.4], [2.1, -1.3, 2.4]]) parts.push(cyl(0.06, 0.07, h, x, h / 2, z, '#8a6a3c', 0, 8));
  parts.push(box(4.0, 0.09, 1.0, 0, 0.98, 0.85, '#6b4b2e'), box(3.9, 0.92, 0.05, 0, 0.5, 1.28, '#2f6a4f', 0), box(0.05, 0.92, 0.9, -1.95, 0.5, 0.85, '#2f6a4f'), box(0.05, 0.92, 0.9, 1.95, 0.5, 0.85, '#2f6a4f'));
  for (const y of [1.0, 1.45, 1.9]) parts.push(box(4.0, 0.05, 0.35, 0, y, -1.1, wood)); parts.push(box(4.1, 2.3, 0.05, 0, 1.2, -1.32, '#4b3a2a'));
  const jar = ['#d9822b', '#c9a24a', '#7a4a26', '#b5462c', '#e2cf9a', '#6b7f3a']; for (const y of [1.14, 1.59, 2.04]) for (let i = 0; i < 12; i++) parts.push(cyl(0.11, 0.11, 0.24, -1.8 + i * 0.33, y, -1.1, jar[Math.floor(R() * 6)], 0, 10), cyl(0.08, 0.08, 0.05, -1.8 + i * 0.33, y + 0.145, -1.1, '#c8ccd0', 4, 10));
  // stove, pans, kettle, glasses
  parts.push(box(0.9, 0.22, 0.6, -0.9, 1.13, 0.75, '#2a2c2e', 4), cyl(0.3, 0.24, 0.24, -1.1, 1.38, 0.75, '#b9bcc0', 4, 18), cyl(0.2, 0.17, 0.3, -0.62, 1.39, 0.75, '#c3c6ca', 4, 16), cyl(0.05, 0.02, 0.26, -0.42, 1.44, 0.75, '#c3c6ca', 4, 8, [0, 0, -0.9]), tint(new THREE.TorusGeometry(0.16, 0.015, 6, 16, Math.PI).translate(-0.62, 1.55, 0.75), '#3a3a3a', 0));
  for (let i = 0; i < 10; i++) parts.push(cyl(0.045, 0.034, 0.12, 0.35 + (i % 5) * 0.15, 1.09, 0.72 + Math.floor(i / 5) * 0.16, '#c98a4a', 5, 10));
  parts.push(cyl(0.2, 0.2, 0.3, 1.5, 1.18, 0.72, '#d9dbdd', 4, 16), box(0.6, 0.3, 0.4, 1.0, 1.18, 0.45, '#9c3b2b'));
  // gas cylinder and a bench
  parts.push(cyl(0.22, 0.22, 0.6, -2.5, 0.32, 0.5, '#b3202b', 0, 14), cyl(0.1, 0.2, 0.12, -2.5, 0.68, 0.5, '#b3202b', 0, 14), box(2.0, 0.07, 0.36, 0.2, 0.48, 2.35, wood), box(0.07, 0.46, 0.3, -0.6, 0.23, 2.35, dark), box(0.07, 0.46, 0.3, 1.0, 0.23, 2.35, dark));
  const body = new THREE.Mesh(join(parts), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { vPars: 'attribute float kind; varying float vK; varying vec3 vL;', vertex: 'vK=kind; vL=position;', fPars: 'varying float vK; varying vec3 vL; uniform float uNight;', color: 'diffuseColor.rgb*=.75+.35*vnoise(vL.xy*13.+vL.z*7.);', rough: 'if(vK>3.5){ roughnessFactor=.25; metalnessFactor=vK>4.5?0.:.9; }', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.62,.3)*uNight*.55*smoothstep(2.9,1.2,vL.y); if(vK>4.5) totalEmissiveRadiance+=vec3(.9,.36,.08)*uNight*.5;' })); body.castShadow = body.receiveShadow = true;
  // roof of corrugated iron
  const rg = new THREE.PlaneGeometry(5.0, 3.6, 60, 2); { const p = rg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = (y + 1.8) / 3.6; p.setXYZ(i, x, 2.5 + k * 0.42 + Math.sin(x * 26) * 0.025, -1.7 + k * 3.6); } rg.computeVertexNormals(); }
  const roof = new THREE.Mesh(rg, patch(new THREE.MeshStandardMaterial({ color: '#4a6f86', roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide }), { fPars: 'uniform float uNight;', color: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.09,.04),smoothstep(.45,.75,fbm(vW.xz*1.7)));', emit: 'if(!gl_FrontFacing) totalEmissiveRadiance+=vec3(.5,.24,.09)*uNight*.5;' })); roof.castShadow = true;
  const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(M); g.add(body, roof); group.add(g);

  // signs
  const boardTex = canvas(1024, 256, (x, w, h) => { x.fillStyle = '#e6f75f'; x.fillRect(0, 0, w, h); x.fillStyle = '#163826'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 150px ${fonts.hindi}`; x.fillText('चाय', w * 0.2, h * 0.54); x.font = `800 104px ${fonts.display}`; x.fillText('LAST STOP', w * 0.66, h * 0.53); x.strokeStyle = '#163826'; x.lineWidth = 12; x.strokeRect(14, 14, w - 28, h - 28); });
  const lit = (t, k) => patch(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: k, roughness: 0.7, side: THREE.DoubleSide }));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), lit(boardTex, 0.75)); board.position.set(0, 3.35, 1.72); board.rotation.x = 0.06; g.add(board);
  const slate = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.0), lit(canvas(384, 512, (x, w, h) => { x.fillStyle = '#17201b'; x.fillRect(0, 0, w, h); x.strokeStyle = '#8a6a3c'; x.lineWidth = 22; x.strokeRect(0, 0, w, h); x.fillStyle = '#f2efe4'; x.font = `600 46px ${fonts.body}`; x.textAlign = 'left'; ['CUTTING  ₹10', 'MASALA   ₹15', 'ADRAK     ₹15', 'A CHAT   FREE'].forEach((t, i) => { x.fillStyle = i === 3 ? '#e6f75f' : '#f2efe4'; x.fillText(t, 36, 110 + i * 96); }); }), 0.35)); slate.position.set(2.75, 0.62, 1.7); slate.rotation.set(-0.16, 0.1, 0); g.add(slate);

  // marigold garlands along the roof
  const fl = []; for (let k = 0; k < 6; k++) for (let i = 0; i <= 14; i++) { const t = i / 14, x = -2.45 + (k + t) * 0.817, y = 2.88 - Math.sin(t * Math.PI) * 0.32; fl.push({ m: inside_(M, x, y, 1.9, 1, 0.8, 1), c: i % 5 === 2 ? '#e8c21a' : '#f07d12' }); }
  const garland = instanced(new THREE.IcosahedronGeometry(0.06, 1), patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { fPars: 'uniform float uNight;', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.35;' }), fl, { color: true }); garland.frustumCulled = false; group.add(garland);

  // bulbs
  const bl = [[-1.2, 2.25, 0.9], [0.3, 2.2, 0.9], [1.6, 2.3, 0.9]].map(([x, y, z]) => ({ m: inside_(M, x, y, z) }));
  const bulbs = instanced(new THREE.SphereGeometry(0.085, 12, 8), new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: 'void main(){ gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'uniform float uNight; uniform vec4 uScan; void main(){ gl_FragColor=vec4(vec3(1.,.66,.3)*(.4+18.*uNight)*(1.-uScan.x),1.); }' }), bl, {}); bulbs.frustumCulled = false; group.add(bulbs);
  v.set(0, 2.3, 1.6).applyMatrix4(M); lights.push({ s: S.chai - 3, p: v.clone(), c: new THREE.Color('#ffa552'), i: 130, r: 24 });
  v.set(-1.0, 1.7, 1.2).applyMatrix4(M); lights.push({ s: S.chai - 5, p: v.clone(), c: new THREE.Color('#ff9a44'), i: 50, r: 12 });

  // plastic chairs, the kind every stall has
  const cg = bake(models.chair.scene.getObjectByName('chair')), chairs = [[-2.6, 2.6, 2.6, '#c22f2b'], [-1.7, 3.1, 3.5, '#2463a8'], [2.0, 3.2, 2.9, '#c22f2b'], [2.9, 2.7, 4.0, '#e9e7df']].map(([x, z, r, c]) => ({ m: inside_(M, x, 0, z).multiply(new THREE.Matrix4().makeRotationY(r)), c }));
  const ch = instanced(cg, patch(new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide })), chairs, { color: true, cast: true }); ch.frustumCulled = false; group.add(ch);

  // steam
  const n = 16, sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { v.set(i % 2 ? -1.1 : -0.62, 1.5, 0.75).applyMatrix4(M); a.set([v.x, v.y, v.z, i / n], i * 4); } sg.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); sg.instanceCount = n;
  const steam = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U }, vertexShader: 'attribute vec4 aA; varying vec2 v; varying float vA; uniform float uTime; void main(){ float t=fract(uTime*.16+aA.w); vec3 p=aA.xyz; p.y+=t*1.5; p.x+=sin(t*5.+aA.w*30.)*.14*t+t*.25; v=uv; vA=smoothstep(0.,.15,t)*smoothstep(1.,.3,t); vec4 m=viewMatrix*vec4(p,1.); m.xy+=position.xy*(.18+t*.75); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec2 v; varying float vA; uniform float uNight; void main(){ float r=length(v-.5); gl_FragColor=vec4(vec3(1.,.78,.55),smoothstep(.5,.0,r)*vA*.13*uNight); }' })); steam.frustumCulled = false; steam.layers.set(1); group.add(steam);
  return { group, lights, matrix: M };
}
