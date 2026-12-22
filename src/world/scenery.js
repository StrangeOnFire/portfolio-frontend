// What is far away: hills, the city's towers and lights, fishing boats, birds.
import * as THREE from 'three';
import { NOISE, AIR_PARS } from './glsl.js';
import { U, patch } from './air.js';
import { at, L, ROAD_Y, S, yaw, landLeft } from './route.js';
import { instanced } from './build.js';
import { rng } from './scatter.js';
import { bake } from './roadside.js';

export function createScenery(models, quality) {
  const group = new THREE.Group(), R = rng(42);
  // ---- ridges
  const noise = (x) => { let s = 0, a = 1; for (let i = 0; i < 8; i++) { const q = x * 2 ** i * 1.7 + i * 13.1, n = Math.floor(q), f = q - n, h = (k) => { const v = Math.sin(k * 127.1) * 43758.5453; return v - Math.floor(v); }; s += a * (h(n) + (h(n + 1) - h(n)) * f * f * (3 - 2 * f)); a *= 0.5; } return s / 2; };
  const ridge = (r, h0, seed, from, to, seg) => {
    const pos = [], idx = [], rows = 9;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, a = ((from + (to - from) * t) * Math.PI) / 180, ends = Math.min(1, Math.min(t, 1 - t) * 6), h = h0 * Math.pow(noise(a * 2.2 + seed), 1.5) * 1.5 * ends * ends;
      for (let j = 0; j <= rows; j++) { const k = j / rows, rr = r - (1 - k) * h * 2.1 - Math.sin(k * 3.1) * noise(a * 9 + seed + j) * h * 0.35; pos.push(Math.sin(a) * rr, -8 + (h + 8) * Math.pow(k, 1.15), -Math.cos(a) * rr); }
      if (i < seg) for (let j = 0; j < rows; j++) { const p = i * (rows + 1) + j; idx.push(p, p + rows + 1, p + 1, p + 1, p + rows + 1, p + rows + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const hill = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: 'varying vec3 vW,vN; void main(){ vW=position; vN=normal; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `${NOISE}${AIR_PARS} varying vec3 vW,vN; uniform float uNight; uniform vec3 uSunCol;
      void main(){ vec3 up=texture2D(uAir,vec2(.5,.8)).rgb; vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.); float l=max(dot(n,uSunDir),0.); float t=fbm(vW.xy*.03+vW.z*.02); vec3 c=vec3(.05,.065,.045)*(.5+t)*(up*1.3+uSunCol*l*.35);
        vec2 g=vec2(atan(vW.x,vW.z)*260.,vW.y*.16); float h=h21(floor(g)); float d=smoothstep(.42,.1,length(fract(g)-.5)); c+=vec3(1.,.66,.32)*step(.965,h)*d*uNight*smoothstep(70.,6.,vW.y)*2.2*step(1.,vW.y);
        c=throughAir(c,vW); gl_FragColor=vec4(machineVision(c,vW),1.); }`,
  });
  for (const a of [[1500, 230, 3.1, -32, 150, 420], [1050, 120, 8.4, -12, 128, 320], [1350, 120, 5.5, -132, -96, 110]]) { const m = new THREE.Mesh(ridge(...a), hill); m.frustumCulled = false; m.renderOrder = -8; group.add(m); }

  // ---- towers: boxes whose windows are drawn in the shader
  const tower = patch(new THREE.MeshStandardMaterial({ color: '#8a8580', roughness: 0.8 }), {
    vPars: 'varying vec3 vL; varying vec3 vB; varying float vId; varying vec3 vSc;',
    vertex: 'vSc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vL=position*vSc; vB=normal; vId=instanceMatrix[3].x*.37+instanceMatrix[3].z*.71;',
    fPars: 'varying vec3 vL; varying vec3 vB; varying float vId; varying vec3 vSc; uniform float uNight,uLamp; float win_; vec3 lit_;',
    color: /* glsl */`
      { vec2 p=abs(vB.x)>.5?vL.zy:vL.xy; float roof=step(.5,abs(vB.y)); float idn=fract(sin(floor(vId))*917.3);
        vec2 cell=vec2(mix(1.7,2.7,idn),3.25); vec2 g=(p+vec2(vSc.x*.5,0.))/cell; vec2 f=fract(g); vec2 id=floor(g);
        float aa=max(fwidth(g.x),fwidth(g.y)); float sharp=1.-smoothstep(.25,.9,aa);
        float wx=mix(.2,.12,fract(idn*5.)); float w=smoothstep(wx,wx+.06,f.x)*smoothstep(1.-wx,.94-wx,f.x)*smoothstep(.30,.36,f.y)*smoothstep(.84,.78,f.y);
        w=mix(.3,w,sharp)*(1.-roof)*step(2.,p.y); win_=w;
        // Flats light up in runs, not at random: the same household has several windows.
        vec2 home=vec2(floor(id.x/mix(2.,4.,fract(idn*3.))),id.y); float hr=h21(home+floor(vId)+vB.xz*31.); float r=h21(id+floor(vId)*3.+vB.xz*17.);
        float on=mix(.25,step(.66,hr)*step(.18,r),sharp); float t_=fract(hr*13.);
        vec3 warm=t_<.55?vec3(1.,.56,.22):t_<.78?vec3(1.,.74,.46):t_<.92?vec3(.86,.92,1.):vec3(.55,.8,1.);
        float lamp=mix(.35,1.,smoothstep(.36,.8,f.y))*(.75+.25*step(.5,fract(r*7.))); // brighter near the ceiling
        lit_=warm*w*on*lamp*(.18+.75*fract(hr*91.)*fract(r*5.+.4));
        float slab=smoothstep(.06,.0,abs(f.y-.02))*(1.-roof)*sharp; diffuseColor.rgb*=1.-.35*slab;
        // a lit edge or crown on some buildings
        float crown=step(.74,idn)*step(46.,vSc.y)*smoothstep(vSc.y-1.1,vSc.y-.8,vL.y)*smoothstep(vSc.y-.1,vSc.y-.3,vL.y)*(1.-roof); vec3 cc=idn>.9?vec3(1.,.2,.35):idn>.8?vec3(.2,.8,1.):vec3(.85,1.,.3); lit_+=cc*crown*1.2;
        diffuseColor.rgb*=mix(.55,1.1,idn)*mix(vec3(1.),vec3(.9,.8,.72),fract(idn*7.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.04,.05),w*.9); }`,
    rough: 'roughnessFactor=mix(roughnessFactor,.18,win_);',
    emit: 'totalEmissiveRadiance+=lit_*uLamp*1.5; totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.5,.26)*uNight*.10*smoothstep(26.,0.,vL.y); { float b=step(.5,vB.y)*step(40.,vSc.y); vec2 q=vL.xz/vSc.xz; totalEmissiveRadiance+=vec3(1.,.05,.03)*b*smoothstep(.06,.03,length(q))*8.*uNight*(.5+.5*sin(uTime*2.+vId)); }',
  });
  const unit = new THREE.BoxGeometry(1, 1, 1); unit.translate(0, 0.5, 0);
  const list = [], p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < quality.towers; i++) {
    const s = S.tunnelOut + 6 + R() * (S.cityOut - S.tunnelOut + 8), out = 48 + Math.pow(R(), 1.35) * 400; if (out > landLeft(s) - 14) continue;
    const far = out / 400, h = 14 + R() * 26 + Math.pow(R(), 3) * (70 + 120 * far), w = 13 + R() * 14; at(s, -out, -3, p);
    list.push({ m: new THREE.Matrix4().compose(p.clone(), q.setFromEuler(e.set(0, yaw(s) + (R() - 0.5) * 0.3, 0)), new THREE.Vector3(w, h, w * (0.7 + R() * 0.6))) });
  }
  // a cluster on the skyline across the water, seen from the sea road
  for (let i = 0; i < Math.round(quality.towers * 0.4); i++) { const a = (28 + R() * 78) * Math.PI / 180, r = 560 + R() * 360, h = 30 + Math.pow(R(), 2.2) * 170, w = 18 + R() * 18; list.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * r + 60, -4, -Math.cos(a) * r), q.setFromEuler(e.set(0, R() * 3, 0)), new THREE.Vector3(w, h, w)) }); }
  const towers = instanced(unit, tower, list); towers.frustumCulled = false; group.add(towers);

  // ---- a carpet of city lights, and the string of lamps round the bay as seen from far above
  const pts = [], cols = [], c = new THREE.Color();
  for (let i = 0; i < quality.lights; i++) { const s = S.tunnelOut + R() * (S.cityOut - S.tunnelOut), out = 30 + Math.pow(R(), 0.8) * 620; if (out > landLeft(s) + 60) continue; at(s, -out, -ROAD_Y + 6 + R() * 16, p); p.x += (R() - 0.5) * 60; p.z += (R() - 0.5) * 60; pts.push(p.x, p.y, p.z); c.set(R() < 0.7 ? '#ffb060' : R() < 0.5 ? '#ffe9c9' : R() < 0.5 ? '#8fd3ff' : '#ff6a5a').multiplyScalar(0.25 + R() * 0.8); cols.push(c.r, c.g, c.b); }
  const carpet = new THREE.BufferGeometry(); carpet.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); carpet.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  // ...and the string of lamps round the bay, which comes on in a wave from the chai stall at the end, both ways round.
  const ringP = [], ringC = []; for (let s = 0; s < L; s += 7.5) for (const d of [-4.2, 4.2]) { at(s, d, 9, p); ringP.push(p.x, p.y, p.z); const k = Math.abs(((s - S.chai + L * 1.5) % L) - L / 2) / (L / 2); ringC.push(1, 0.62, 1 - k); }
  const ring = new THREE.BufferGeometry(); ring.setAttribute('position', new THREE.Float32BufferAttribute(ringP, 3)); ring.setAttribute('color', new THREE.Float32BufferAttribute(ringC, 3));
  const dot = (uGain, size) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uGain, uPx: { value: 1 }, uSize: { value: size } }, vertexShader: 'attribute vec3 color; varying vec3 vC; uniform float uPx,uSize; uniform float uNight; varying float vF; void main(){ vC=color; vec4 m=modelViewMatrix*vec4(position,1.); float d=-m.z; vF=exp(-d*.00055)*uNight; gl_PointSize=max(uSize*260./d,1.5)*uPx; gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec3 vC; varying float vF; uniform float uGain; uniform vec4 uScan; void main(){ float r=length(gl_PointCoord-.5); float a=smoothstep(.5,.0,r); gl_FragColor=vec4(vC*a*a*vF*uGain*(1.-uScan.x),1.); }' });
  const gCarpet = { value: 2.4 }, gRing = { value: 0 }, uWave = { value: 1 };
  const carpetPts = new THREE.Points(carpet, dot(gCarpet, 5)), ringPts = new THREE.Points(ring, dot(gRing, 12));
  // In the ring, blue is how far round the loop from the stall each lamp is (0 at the stall, 1 at the notch); the wave lights them in that order, white-hot as it arrives.
  ringPts.material.onBeforeCompile = (sh) => { sh.uniforms.uWave = uWave; sh.vertexShader = sh.vertexShader.replace('void main(){ vC=color;', 'uniform float uWave; void main(){ float k=1.-color.b; float on=smoothstep(k-.002,k+.002,uWave*1.02); vC=mix(vec3(1.,.62,.26),vec3(1.,.16,.34)*1.6,on)+vec3(1.,.85,.9)*exp(-abs(uWave-k)*45.)*4.*step(k,uWave*1.02)*step(uWave,.999);'); };
  ringPts.material.customProgramCacheKey = () => 'ring-wave'; for (const m of [carpetPts, ringPts]) { m.frustumCulled = false; group.add(m); }

  // ---- boats at anchor
  const bg = bake(models.boat.scene.getObjectByName('boat'));
  const boatMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), { vertex: '{ float ph=instanceMatrix[3].x; transformed.y+=sin(uTime*.8+ph)*.22; float a=sin(uTime*.6+ph)*.035; transformed.xy=mat2(cos(a),-sin(a),sin(a),cos(a))*transformed.xy; }', emit: 'totalEmissiveRadiance+=vec3(1.,.8,.45)*uNight*.5*step(2.2,vW.y)*step(vW.y,3.6)*step(.4,diffuseColor.g);', fPars: 'uniform float uNight;' });
  const boats = [[-292, -10, 0.6], [-350, 130, 2.2], [-395, -150, -0.4], [60, 40, 0.9], [-60, 90, -1.2], [-420, 40, 1.4], [40, 345, 2.0]].slice(0, quality.low ? 4 : 7).map(([x, z, a]) => ({ m: new THREE.Matrix4().makeRotationY(a).setPosition(x, -0.55, z) }));
  const boatMesh = instanced(bg, boatMat, boats, { layer: quality.low ? 1 : 0 }); boatMesh.frustumCulled = false; group.add(boatMesh);

  // ---- birds going home across the sunset
  const bird = new THREE.BufferGeometry(); bird.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, -0.75, 0.0, 0.1, 0, 0, 0.2, 0, 0, -0.25, 0, 0, 0.2, 0.75, 0.0, 0.1], 3));
  const bm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U }, vertexShader: 'attribute vec4 aB; uniform float uTime; varying float vA; void main(){ vec3 p=position*1.15; p.y+=abs(position.x)*sin(uTime*7.+aB.w*20.)*.8; vec3 w=vec3(-150.+mod(uTime*5.5+aB.x,380.)-190.,aB.y+sin(uTime*.4+aB.w*9.)*2.,aB.z); vA=1.; p=vec3(p.z,p.y,p.x); gl_Position=projectionMatrix*viewMatrix*vec4(w+p,1.); }', fragmentShader: 'uniform float uNight; uniform vec4 uScan; void main(){ if(uNight>.8||uScan.x>.5) discard; gl_FragColor=vec4(vec3(.03,.02,.03),1.); }' });
  const flock = new THREE.InstancedBufferGeometry(); flock.setAttribute('position', bird.attributes.position); const nb = 34, aB = new Float32Array(nb * 4); for (let i = 0; i < nb; i++) aB.set([R() * 90 + (i % 3) * 120, 26 + R() * 22, 20 + R() * 120 - (i % 2) * 130, R()], i * 4); flock.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4)); flock.instanceCount = nb;
  const birds = new THREE.Mesh(flock, bm); birds.frustumCulled = false; group.add(birds);

  // ---- kites over the sea front: it is Uttarayan, and the whole city is on its roofs
  const kites = createKites(R, kiteMat());
  group.add(kites.group);

  return { group, towers, gRing, gCarpet, uWave, birds, kites, setPx(v) { carpetPts.material.uniforms.uPx.value = ringPts.material.uniforms.uPx.value = v; } };
}

// A patang: a paper diamond on a bamboo cross, two colours, a little tail. Lit from behind by the low sun.
function kiteMat() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...U, uKite: { value: 0 } },
    vertexShader: /* glsl */`attribute vec4 aK; attribute vec3 aC1,aC2; uniform float uTime; varying vec2 vQ; varying vec3 vW,vC1,vC2; varying float vTail,vPat;
      void main(){ vQ=position.xy; vTail=step(.5,position.z); vC1=aC1; vC2=aC2; vPat=fract(aK.w*7.);
        vec3 p=position; float ph=aK.w*40.;
        if(vTail>.5){ float k=-p.y-1.; p.x+=sin(uTime*5.+ph+k*3.)*.18*k; p.z=0.; } // the tail flicks in the wind
        float sz=1.7+aK.w*1.1; p.xy*=sz;
        // Swaying on the string, nose into the wind.
        float yaw=aK.w*6.28+sin(uTime*.4+ph)*.25, tilt=-.5+sin(uTime*1.3+ph)*.12, roll=sin(uTime*.9+ph*1.7)*.35;
        mat3 Rz=mat3(cos(roll),sin(roll),0.,-sin(roll),cos(roll),0.,0.,0.,1.); mat3 Rx=mat3(1.,0.,0.,0.,cos(tilt),sin(tilt),0.,-sin(tilt),cos(tilt)); mat3 Ry=mat3(cos(yaw),0.,-sin(yaw),0.,1.,0.,sin(yaw),0.,cos(yaw));
        vec3 c=aK.xyz+vec3(sin(uTime*.31+ph)*3.,sin(uTime*.53+ph)*1.6,cos(uTime*.27+ph)*3.);
        vec4 w=vec4(c+Ry*Rx*Rz*p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`${NOISE}${AIR_PARS} uniform float uKite,uNight; uniform vec3 uSunCol; varying vec2 vQ; varying vec3 vW,vC1,vC2; varying float vTail,vPat;
      void main(){ vec3 c;
        if(vTail>.5){ c=vC2; }
        else { vec2 q=vQ; float d=abs(q.x)+abs(q.y-.1)*.8; if(d>1.) discard;
          c=mix(vC1,vC2,vPat<.33?step(0.,q.x*q.y):vPat<.66?step(.55,d):step(q.y,-.3));
          float spar=max(smoothstep(.035,.0,abs(q.x)),smoothstep(.03,.0,abs(q.y-.35+q.x*q.x*.25)))*step(d,.98); c=mix(c,vec3(.32,.22,.1),spar*.8); }
        // Paper glows with the sun behind it.
        vec3 v=normalize(vW-cameraPosition); float back=pow(max(dot(v,uSunDir),0.),2.);
        vec3 o=c*(.35+uSunCol*.08+back*uSunCol*.25);
        o=throughAir(o,vW); gl_FragColor=vec4(o,uKite*(1.-uNight)); }`,
  });
}
function createKites(R, mat) {
  // One diamond (z=0) and a tail of little paper bows hanging below it (z=1 marks the tail).
  const tail = [];
  for (let k = 0; k < 4; k++) { const y = -0.95 - k * 0.38; tail.push(-0.14, y, 1, 0.14, y - 0.12, 1, 0.14, y, 1, -0.14, y, 1, -0.14, y - 0.12, 1, 0.14, y - 0.12, 1); }
  const g = new THREE.InstancedBufferGeometry();
  const top = [0, 1.15, 0], left = [-0.8, 0.1, 0], bot = [0, -0.75, 0], right = [0.8, 0.1, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute([...top, ...left, ...bot, ...top, ...bot, ...right, ...tail], 3));
  const palette = ['#ff2d55', '#ffd60a', '#ff7a00', '#2ec4b6', '#7b2ff7', '#ff4fd8', '#00b4ff', '#f4f1de', '#e63946', '#06d6a0'];
  const n = 46, K = new Float32Array(n * 4), C1 = new Float32Array(n * 3), C2 = new Float32Array(n * 3), p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const s = 30 + R() * 620, side = R() < 0.6 ? -1 : 1, d = side < 0 ? -18 - R() * 70 : 16 + R() * 50;
    at(s, d, 12 + R() * 34, p); K.set([p.x, p.y, p.z, R()], i * 4);
    c.set(palette[Math.floor(R() * palette.length)]).convertSRGBToLinear().toArray(C1, i * 3); c.set(palette[Math.floor(R() * palette.length)]).convertSRGBToLinear().toArray(C2, i * 3);
  }
  g.setAttribute('aK', new THREE.InstancedBufferAttribute(K, 4)); g.setAttribute('aC1', new THREE.InstancedBufferAttribute(C1, 3)); g.setAttribute('aC2', new THREE.InstancedBufferAttribute(C2, 3)); g.instanceCount = n;
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.layers.set(1);
  return { group: new THREE.Group().add(mesh), set(v) { mat.uniforms.uKite.value = v; mesh.visible = v > 0.01; } };
}
