// Three stops, one for each project: an LED billboard over the road, and a landmark that says what the project is.
import * as THREE from 'three';
import { patch, U } from './air.js';
import { NOISE, AIR_PARS } from './glsl.js';
import { at, S, yaw, ROAD_Y, frame } from './route.js';
import { box, cyl, join, stand, inside_, canvas, instanced } from './build.js';
import { rng } from './scatter.js';

export const STOPS = [S.stop1, S.stop2, S.stop3];
const W = 19, H = 8.79;

function screenMaterial(map, gain) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, map: { value: map }, uOn: { value: 0 }, uGain: { value: gain } },
    vertexShader: 'varying vec2 v; varying vec3 vW; void main(){ v=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${NOISE}${AIR_PARS} uniform sampler2D map; uniform float uOn,uGain; varying vec2 v; varying vec3 vW;
      void main(){ vec2 g=v*vec2(288.,133.); float aa=max(fwidth(g.x),fwidth(g.y)); vec2 c=(floor(g)+.5)/vec2(288.,133.); float led=1.-smoothstep(.25,.9,aa);
        // Boots like a real LED wall: rows light up, then the picture settles.
        float row=h11(floor(v.y*19.)); float boot=smoothstep(row*.6,row*.6+.25,uOn*1.1); float tear=(1.-boot)*.06*(row-.5);
        vec3 col=texture2D(map,mix(v,c,led)+vec2(tear,0.)).rgb; col=pow(col,vec3(2.2));
        float d=length(fract(g)-.5); col*=mix(1.,smoothstep(.62,.30,d)*1.45,led); col*=.96+.04*sin(v.y*420.-uTime*9.);
        col*=1.+.08*smoothstep(.02,.0,abs(fract(v.y*.5-uTime*.11)-.5)-.0);
        float rim=smoothstep(.012,.0,min(min(v.x,1.-v.x)*2.16,min(v.y,1.-v.y))); vec3 o=col*uGain*boot+vec3(.85,1.,.3)*rim*1.6*boot+vec3(.004,.005,.007); o=throughAir(machineVision(o,vW),vW); gl_FragColor=vec4(o,1.); }`,
  });
}

export function createStops(images, quality, fonts) {
  const group = new THREE.Group(), R = rng(77), lights = [], screens = [], v = new THREE.Vector3();
  const steel = patch(new THREE.MeshStandardMaterial({ color: '#22262a', metalness: 0.7, roughness: 0.5 }));
  const truss = [box(0.4, 6, 0.4, -7, -3 - H / 2, -0.7), box(0.4, 6, 0.4, 7, -3 - H / 2, -0.7), box(0.4, 6, 0.4, 0, -3 - H / 2, -0.7), box(W + 0.5, H + 0.5, 0.28, 0, 0, -0.2), box(W + 0.9, 0.18, 0.9, 0, -H / 2 - 0.35, 0.15)];
  for (let i = 0; i < 15; i++) truss.push(box(0.1, H + 1.2, 0.1, -8.4 + i * 1.2, 0, -0.8, '#fff', 0, [0, 0, i % 2 ? 0.28 : -0.28]));
  for (let i = -4; i <= 4; i++) truss.push(box(0.06, 0.06, 1.5, i * 2.1, H / 2 + 0.5, 0.5), box(0.5, 0.14, 0.22, i * 2.1, H / 2 + 0.45, 1.2));
  const trussGeo = join(truss);
  STOPS.forEach((s, i) => {
    const g = new THREE.Group(); g.matrixAutoUpdate = false;
    g.matrix.copy(stand(s + 14, -19.5, 10.9, -1, -1.02)); // turned to face the traffic
    const frameM = new THREE.Mesh(trussGeo, steel); frameM.castShadow = true;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(W, H), screenMaterial(images[i], [2.6, 0.85, 1.5][i])); scr.position.z = 0.02; g.add(frameM, scr); group.add(g); screens.push(scr.material.uniforms.uOn);
    at(s + 9, -11, 8, v); lights.push({ s: s + 4, p: v.clone(), c: new THREE.Color(['#6fb7ff', '#bfe9c2', '#ff8fa8'][i]), i: 420, r: 42, stop: i });
  });

  // ---- 1. Twinamics: a tower, and its digital twin
  {
    const s = STOPS[0] + 64, mats = []; const solid = new THREE.Group(); group.add(solid);
    const holo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, uDraw: { value: 0 }, uDim: { value: 1 } },
      vertexShader: 'varying vec3 vL; varying vec3 vB; varying vec3 vW; void main(){ vL=position; vB=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `${NOISE} varying vec3 vL,vB,vW; uniform float uTime,uDraw,uNight,uDim; uniform vec4 uScan;
        float line(float x,float w){ float f=abs(fract(x-.5)-.5)/fwidth(x); return 1.-smoothstep(w,w+1.,f); }
        void main(){ vec2 p=abs(vB.x)>.5?vL.zy:vL.xy; if(abs(vB.y)>.5) p=vL.xz; float g=max(line(p.x/2.4,.4),line(p.y/3.3,.4)); float edge=0.; float sweep=exp(-abs(vL.y-mod(uTime*16.,120.))*.22); float h=smoothstep(uDraw*96.+1.,uDraw*96.-1.,vL.y); float tip=exp(-abs(vL.y-uDraw*96.)*.5)*step(uDraw,.995)*step(.001,uDraw); float nodes=step(.93,h21(floor(p/vec2(2.4,3.3))+floor(uTime*.7)))*.5; vec3 c=vec3(.55,1.,.42)*(g*.75+nodes*.6+.035)+vec3(.8,1.,.7)*sweep*(g+.15)*1.3+vec3(.9,1.,.4)*tip*2.; gl_FragColor=vec4(c*h*(.75+.25*sin(uTime*21.+vL.y*.4))*.95*uDim*uNight*(1.-uScan.x),1.); }` });
    const geo = join([box(15, 78, 15, 0, 39, 0), box(11, 14, 11, 0, 85, 0), box(0.6, 12, 0.6, 0, 98, 0)]);
    const t = new THREE.Mesh(geo, patch(new THREE.MeshStandardMaterial({ color: '#59616a', roughness: 0.4 }), { vPars: 'varying vec3 vL; varying vec3 vB;', vertex: 'vL=position; vB=normal;', fPars: 'varying vec3 vL; varying vec3 vB; uniform float uNight; float w_;', color: '{ vec2 p=abs(vB.x)>.5?vL.zy:vL.xy; vec2 g=p/vec2(1.9,3.3); vec2 f=fract(g); w_=smoothstep(.16,.21,f.x)*smoothstep(.84,.79,f.x)*smoothstep(.30,.36,f.y)*smoothstep(.84,.78,f.y)*(1.-step(.5,abs(vB.y))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.05,.07),w_); float r=h21(floor(g)+vB.xz*9.); vec3 k=mix(vec3(1.,.72,.42),vec3(.7,.88,1.),step(.55,fract(r*17.))); totalEmissiveRadiance+=k*w_*step(.5,r)*(.3+.9*fract(r*71.))*uNight; float ed=smoothstep(7.1,7.5,max(abs(vL.x),abs(vL.z)))*step(abs(abs(vL.x)-abs(vL.z)),.5); totalEmissiveRadiance+=vec3(.55,1.,.42)*ed*3.*uNight; }' }));
    const h = new THREE.Mesh(geo, holo); for (const [m, d] of [[t, -58], [h, -58]]) { m.matrixAutoUpdate = false; m.matrix.copy(stand(s, d, -3, -1, -0.5)); m.frustumCulled = false; group.add(m); }
    h.matrix.copy(stand(s + 44, -44, -3, -1, -0.5));
    mats.push(holo); group.userData.holo = holo.uniforms.uDraw; group.userData.holoDim = holo.uniforms.uDim;
  }
  // ---- 2. Bridik: a cable-stayed gate over the road whose last gap closes as you reach it
  {
    const s = STOPS[1] + 46, parts = []; const m0 = stand(s, 0, 0, -1).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    const leg = (x) => { const g = new THREE.CylinderGeometry(0.75, 1.15, 30, 6); g.rotateY(Math.PI / 6); const a = Math.atan2(10.6, 29); g.applyMatrix4(new THREE.Matrix4().makeRotationZ(x * a)); g.translate(x * 6.9, 13.5, 0); g.deleteAttribute('uv'); return g.toNonIndexed(); };
    const mast = new THREE.CylinderGeometry(0.5, 1.15, 26, 6); mast.translate(0, 40, 0); mast.deleteAttribute('uv'); parts.push(leg(1), leg(-1), mast.toNonIndexed());
    const cross = new THREE.BoxGeometry(21, 1, 1.2); cross.translate(0, 9.4, 0); cross.deleteAttribute('uv'); parts.push(cross.toNonIndexed());
    const py = new THREE.Mesh(join(parts), patch(new THREE.MeshStandardMaterial({ color: '#b9bec0', roughness: 0.7 }), { fPars: 'uniform float uNight;', emit: 'totalEmissiveRadiance+=vec3(.10,.17,.13)*uNight*(.4+.6*smoothstep(0.,50.,vW.y));' })); py.matrixAutoUpdate = false; py.matrix.copy(m0); py.castShadow = true; py.frustumCulled = false; group.add(py);
    const cp = [], cu = [], ci = [], a = new THREE.Vector3(), b = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), upv = new THREE.Vector3(0, 1, 0); let k = 0;
    for (const sd of [-1, 1]) for (const dir_ of [-1, 1]) for (let i = 1; i <= 9; i++) {
      at(s, 0, 30 + i * 2.5, a); at(s + dir_ * (4 + i * 2.2), sd * 9.9, 0.4, b); dir.subVectors(b, a); side.crossVectors(dir, upv).normalize().multiplyScalar(0.07);
      const base = cp.length / 3; for (const [p, t] of [[a, 0], [b, 1]]) for (const w of [-1, 1]) { cp.push(p.x + side.x * w, p.y + (w * 0.07), p.z + side.z * w); cu.push(t, i / 9); } ci.push(base, base + 1, base + 2, base + 1, base + 3, base + 2); k++;
    }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2)); cg.setIndex(ci);
    const uGate = { value: 0 };
    const cm = new THREE.Mesh(cg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uGate }, vertexShader: 'varying vec2 v; varying vec3 vW; void main(){ v=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `${NOISE}${AIR_PARS} varying vec2 v; varying vec3 vW; uniform float uGate,uNight; void main(){ float on=smoothstep(v.y*.8,v.y*.8+.12,uGate); float pulse=exp(-abs(fract(v.x*.8+uTime*.35+v.y*.7)-.5)*9.); vec3 c=mix(vec3(.10,.11,.12),mix(vec3(.45,1.,.55),vec3(.95,1.,.35),v.y)*(1.1+pulse*3.2),on*uNight); gl_FragColor=vec4(throughAir(machineVision(c,vW),vW),1.); }` })); cm.frustumCulled = false; group.add(cm);
    group.userData.gate = uGate;
  }
  // ---- 3. Ezage: a wall of phones, and reactions floating up off them
  {
    const s = STOPS[2], icon = canvas(512, 128, (x) => { const d = [(c) => { c.beginPath(); c.moveTo(64, 104); c.bezierCurveTo(-4, 58, 22, 8, 64, 40); c.bezierCurveTo(106, 8, 132, 58, 64, 104); c.fill(); }, (c) => { c.beginPath(); c.roundRect(14, 24, 100, 64, 24); c.fill(); c.beginPath(); c.moveTo(34, 80); c.lineTo(30, 112); c.lineTo(62, 84); c.fill(); c.globalCompositeOperation = 'destination-out'; for (const q of [42, 64, 86]) { c.beginPath(); c.arc(q, 56, 7, 0, 7); c.fill(); } c.globalCompositeOperation = 'source-over'; }, (c) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 22 : 52; c.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } c.fill(); }, (c) => { c.font = '800 58px sans-serif'; c.textAlign = 'center'; c.fillText('+1K', 64, 86); }]; d.forEach((f, i) => { x.save(); x.translate(i * 128, 0); x.fillStyle = '#fff'; f(x); x.restore(); }); });
    const n = 34, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4), cols = ['#ff4f8b', '#3fe0ff', '#e6f75f', '#ffb638'], c = new THREE.Color();
    for (let i = 0; i < n; i++) { const ty = Math.floor(R() * 4); at(s + 4 + R() * 20, -20 + R() * 8, 5 + R() * 6, v); A.set([v.x, v.y, v.z, R()], i * 4); c.set(cols[R() < 0.5 ? 0 : ty]); B.set([c.r, c.g, c.b, ty], i * 4); }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
    const uPop = { value: 0 };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, map: { value: icon }, uPop }, vertexShader: 'attribute vec4 aA,aB; varying vec2 v; varying vec3 vC; varying float vA; uniform float uTime,uPop; void main(){ float t=fract(uTime*.07+aA.w); vec3 p=aA.xyz; p.y+=t*13.; p.x+=sin(uTime*.9+aA.w*30.)*.9; p.z+=cos(uTime*.7+aA.w*50.)*.6; v=vec2((uv.x+aB.w)/4.,uv.y); vC=aB.rgb; vA=smoothstep(0.,.1,t)*smoothstep(1.,.65,t)*uPop; vec4 m=viewMatrix*vec4(p,1.); m.xy+=position.xy*(.5+.4*aA.w)*(.6+.4*smoothstep(0.,.15,t)); gl_Position=projectionMatrix*m; }', fragmentShader: 'uniform sampler2D map; uniform vec4 uScan; varying vec2 v; varying vec3 vC; varying float vA; void main(){ float a=texture2D(map,v).a; gl_FragColor=vec4(vC*a*vA*1.7*(1.-uScan.x),1.); }' })); m.frustumCulled = false; group.add(m);
    group.userData.pop = uPop;
  }
  return { group, lights, screens };
}
