// The road and everything that runs alongside it: kerbs, pavements, sea wall, embankments.
// Each is a "ribbon": a cross-section [(d, h), ...] swept along the route.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, U } from './air.js';
import { frame, L, ROAD_Y, S, landLeft, landRight, WATER, nearest, inside } from './route.js';

/** Sweep a profile along the road from s0 to s1. Every segment of the profile is faceted.
 *  UV is (metres across the profile, metres along the road). */
export function ribbon(profile, s0, s1, step = 4) {
  const rows = Math.max(1, Math.round((s1 - s0) / step)), segs = profile.length - 1, pos = [], nor = [], uv = [], idx = [], f = {};
  let u = profile[0][0];
  for (let k = 0; k < segs; k++) {
    const [d0, h0] = profile[k], [d1, h1] = profile[k + 1], len = Math.hypot(d1 - d0, h1 - h0) || 1e-4, nd = -(h1 - h0) / len, nh = (d1 - d0) / len, base = pos.length / 3;
    for (let j = 0; j <= rows; j++) {
      const s = s0 + ((s1 - s0) * j) / rows; frame(s, f);
      for (const [d, h, uu] of [[d0, h0, u], [d1, h1, u + len]]) { pos.push(f.x - f.tz * d, ROAD_Y + h, f.z + f.tx * d); nor.push(-f.tz * nd, nh, f.tx * nd); uv.push(uu, s); }
      if (j < rows) { const a = base + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    u += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const ss01 = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const LAMP_GAP = 30;
export const G = { uLampFrom: { value: 0 }, uLampTo: { value: -1 }, uLampCol: { value: new THREE.Color(1.0, 0.62, 0.28) }, uCull: { value: new THREE.Vector2(0, 0) } };

// Street-lamp light lying on whatever is near the road: pools every LAMP_GAP metres, analytic, so it costs nothing.
const POOLS = /* glsl */`
uniform float uLampFrom,uLampTo,uLamp; uniform vec3 uLampCol;
float lampPool(float d,float s){ float q=(fract(s/${LAMP_GAP}.)-.5)*${LAMP_GAP}.; float on=smoothstep(uLampTo+4.,uLampTo-10.,s)*step(uLampFrom,s); float tun=smoothstep(${(S.tunnelIn - 4).toFixed(1)},${(S.tunnelIn + 4).toFixed(1)},s)*smoothstep(${(S.tunnelOut + 4).toFixed(1)},${(S.tunnelOut - 4).toFixed(1)},s); float a=abs(d)-3.; return exp(-q*q/70.)*exp(-a*a/34.)*on*(1.-tun); }
`;

export function createGround(tex, quality) {
  const aniso = quality.aniso;
  const set = (t, m, srgb) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / m, 1 / m); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.needsUpdate = true; return t; };
  const pbr = (name, metres, o = {}) => ({ map: set(tex[name + '_c'], metres, true), normalMap: set(tex[name + '_n'], metres), roughnessMap: tex[name + '_arm'] ? set(tex[name + '_arm'], metres) : null, ...o });
  const group = new THREE.Group();

  // ---- asphalt
  const road = patch(new THREE.MeshStandardMaterial({ ...pbr('asphalt', 3.4), normalScale: new THREE.Vector2(0.8, 0.8) }), {
    uniforms: { ...G, uMirror: U.uMirror, uMirrorM: U.uMirrorM },
    vPars: 'varying vec2 vR;', vertex: 'vR=uv;',
    fPars: `varying vec2 vR; uniform float uWet,uRain,uMirrorOn; uniform sampler2D uMirror; uniform mat4 uMirrorM; float pud_,wet_;${POOLS}`,
    color: /* glsl */`
      float d_=vR.x,s_=vR.y,ad=abs(d_);
      { vec3 far_=texture2D(map,vMapUv*.31+.37).rgb; diffuseColor.rgb=mix(diffuseColor.rgb,far_,.45*vnoise(vR*.09)); }
      diffuseColor.rgb*=.62+.5*fbm(vR*vec2(.35,.06)+9.);
      { float t=abs(abs(ad-(ad<4.95?2.9:7.0))-.82); diffuseColor.rgb*=1.-.22*smoothstep(.55,.1,t)*(.5+.5*vnoise(vec2(d_*2.,s_*.12))); }
      float worn=smoothstep(.22,.58,fbm(vec2(d_*4.,s_*1.5))*.7+fbm(vR*.35)*.45);
      float line=smoothstep(.085,.055,abs(ad-8.75))+smoothstep(.08,.05,abs(ad-4.95))*step(fract(s_/9.),.4);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.65,.61),clamp(line,0.,1.)*worn*.9);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.5,.06),smoothstep(.09,.06,abs(ad-1.12))*worn*.9);
      pud_=smoothstep(.40,.60,fbm(vR*vec2(.13,.055)+3.)+.10*smoothstep(5.,9.,ad)-.06);
      wet_=uWet;
      diffuseColor.rgb*=mix(1.,mix(.55,.34,pud_),wet_);`,
    rough: 'roughnessFactor=mix(roughnessFactor,mix(.34,.07,pud_),wet_);',
    normal: /* glsl */`
      normal=normalize(mix(normal,nonPerturbedNormal,wet_*mix(.45,.96,pud_)));
      if(uRain>.01){ vec2 rp=vR*2.2; vec2 ip=floor(rp),fp=fract(rp)-.5; float h=h21(ip); float tt=fract(uTime*1.7+h); float r=length(fp); float ring=sin((r-tt*.5)*46.)*smoothstep(.07,0.,abs(r-tt*.5))*(1.-tt); float near_=smoothstep(34.,6.,length(vViewPosition)); vec2 o=normalize(fp+1e-4)*ring*.34*uRain*near_; vec4 wn=vec4(o.x,0.,o.y,0.); normal=normalize(normal+(viewMatrix*wn).xyz); }`,
    emit: 'totalEmissiveRadiance+=diffuseColor.rgb*uLampCol*lampPool(vR.x,vR.y)*uLamp*3.4;',
    out: /* glsl */`
      if(uMirrorOn>.5){
        vec3 nW=normalize((vec4(normal,0.)*viewMatrix).xyz), toC=normalize(cameraPosition-vW);
        vec4 q_=uMirrorM*vec4(vW,1.); vec2 m_=q_.xy/q_.w;
        float far_=length(cameraPosition-vW);
        float mask=wet_*mix(.42,1.,pud_);
        vec2 wob=nW.xz*vec2(.035,.07);
        vec3 r_=vec3(0.); float tw=0.; float spread=mix(.030,.006,pud_); float j=h21(gl_FragCoord.xy);
        for(int i=0;i<5;i++){ float k=(float(i)+j)/5.-.5; float w=1.-abs(k); r_+=min(texture2D(uMirror,m_+wob+vec2(0.,k*spread*2.2),mix(2.2,.4,pud_)).rgb,vec3(12.))*w; tw+=w; } r_/=tw;
        float f_=.05+.95*pow(1.-max(dot(nW,toC),0.),4.2);
        outgoingLight=mix(outgoingLight,r_,clamp(f_*mask,0.,.94));
      }`,
  });
  const roadMesh = new THREE.Mesh(ribbon([[-9.2, 0], [9.2, 0]], 0, L, 3), road); roadMesh.receiveShadow = true; roadMesh.layers.set(1); roadMesh.frustumCulled = false; group.add(roadMesh);

  // ---- things that receive lamp light but do not mirror
  const lit = (o, extra = {}) => patch(new THREE.MeshStandardMaterial(o), { uniforms: G, vPars: 'varying vec2 vR; attribute float lane; varying float vLane;', vertex: 'vR=uv; vLane=lane;', fPars: `varying vec2 vR; varying float vLane; uniform float uWet;${POOLS}`, emit: 'totalEmissiveRadiance+=diffuseColor.rgb*uLampCol*lampPool(vLane,vR.y)*uLamp*2.6;', ...extra });
  const withLane = (g, d) => { const n = g.attributes.position.count, a = new Float32Array(n); if (typeof d === 'number') a.fill(d); else { const uv = g.attributes.uv; for (let i = 0; i < n; i++) a[i] = d[0] + (d[1] - d[0]) * 0.5 + uv.getX(i) * 0; } g.setAttribute('lane', new THREE.BufferAttribute(a, 1)); return g; };
  const add = (geos, mat, shadow = true, layer = 1) => { const m = new THREE.Mesh(mergeGeometries(geos), mat); m.receiveShadow = true; m.castShadow = shadow; m.layers.set(layer); m.frustumCulled = false; group.add(m); return m; };
  const wetStone = { color: 'diffuseColor.rgb*=mix(1.,.6,uWet); diffuseColor.rgb*=.75+.4*fbm(vR*.23);', rough: 'roughnessFactor=mix(roughnessFactor,.3,uWet*.8);' };

  const T0 = S.tunnelIn, T1 = S.tunnelOut, C0 = S.bazaarIn - 22, C1 = S.cityOut;
  const open = [[0, T0], [T1, L]]; // everywhere but the tunnel
  // Painted kerbs: black and yellow, as on every Indian sea front.
  const kerb = lit({ roughness: 0.75 }, { color: 'diffuseColor.rgb=mix(vec3(.62,.45,.05),vec3(.025),step(.5,fract(vR.y/1.8)))*(.65+.5*fbm(vR*vec2(3.,1.3))); diffuseColor.rgb*=mix(1.,.7,uWet);', rough: 'roughnessFactor=mix(roughnessFactor,.35,uWet);' });
  const kerbs = [];
  for (const [a, b] of open) kerbs.push(withLane(ribbon([[-9.46, 0.17], [-9.2, 0.15], [-9.2, 0]].map(([d, h]) => [d, h]), a, b), -9), withLane(ribbon([[9.2, 0], [9.2, 0.15], [9.46, 0.17]], a, b), 9));
  kerbs.push(withLane(ribbon([[-0.72, 0], [-0.72, 0.2], [-0.5, 0.22]], 0, L), -0.8), withLane(ribbon([[0.5, 0.22], [0.72, 0.2], [0.72, 0]], 0, L), 0.8));
  add(kerbs, kerb);
  // Median planting strip
  const soil = lit({ color: '#2b2a1d', roughness: 1 }, { color: 'diffuseColor.rgb*=.6+.9*fbm(vR*1.7);' });
  add([withLane(ribbon([[-0.5, 0.2], [0, 0.27], [0.5, 0.2]], 0, L), 0)], soil);

  // Pavements
  const paver = lit(pbr('pavers', 2.4), wetStone), pav = [];
  for (const [a, b] of [[0, T0], [C1, L]]) pav.push(withLane(ribbon([[-14.4, 0.2], [-9.46, 0.17]], a, b), -11));
  pav.push(withLane(ribbon([[-13.6, 0.2], [-9.46, 0.17]], T1, C1), -11));
  for (const [a, b] of open) pav.push(withLane(ribbon([[9.46, 0.17], [13.6, 0.2]], a, b), 11));
  add(pav, paver);

  // Sea wall: a broad, low parapet you could sit on, and the concrete apron behind it.
  const conc = lit(pbr('concrete', 3.2, { color: '#b9b2a6' }), { ...wetStone, color: wetStone.color + 'diffuseColor.rgb*=mix(.72,1.,smoothstep(0.,.5,fract(vR.x*.5)));' }), wall = [];
  for (const [a, b] of [[0, T0], [C1, L]]) wall.push(withLane(ribbon([[-15.6, -1.2], [-15.6, 0.56], [-15.5, 0.64], [-14.6, 0.64], [-14.5, 0.56], [-14.4, 0.2]], a, b), -14));
  for (const [a, b] of open) wall.push(withLane(ribbon([[13.6, 0.2], [13.7, 0.62], [14.15, 0.64], [14.25, -0.9]], a, b), 14));
  wall.push(withLane(ribbon([[-13.8, -0.6], [-13.6, 0.2]], T1, C1), -13));
  add(wall, conc, true, 1);

  // Rock embankments down into the water
  const rock = lit(pbr('rockface', 5, { color: '#8d857c' }), { color: 'diffuseColor.rgb*=.5+.8*fbm(vR*.4); { float wl=smoothstep(1.4,-.2,vW.y); diffuseColor.rgb*=mix(1.,.28,wl); }', rough: 'roughnessFactor=mix(roughnessFactor,.28,smoothstep(1.8,.1,vW.y));' }), banks = [];
  for (const [a, b] of [[0, T0 + 6], [C1 - 6, L]]) banks.push(withLane(ribbon([[-27, -7], [-20.5, -3.3], [-15.6, -0.7]], a, b, 6), -20));
  banks.push(withLane(ribbon([[14.2, -0.7], [19, -3.4], [26, -7]], 0, L, 6), 20));
  add(banks, rock, false);

  // Land behind the road where the bay has a hinterland: the headland and the city ground.
  const size = 1500, n = quality.low ? 84 : 150, g = new THREE.PlaneGeometry(size, size, n, n); g.rotateX(-Math.PI / 2); g.translate(WATER.cx + 60, 0, WATER.cz);
  const p = g.attributes.position, q = {};
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); nearest(x, z, q);
    const reach = landLeft(q.s), out = -q.d;
    let y = -9;
    if (out > 4 && reach > 30 && !inside(x, z)) { const shore = reach - out; if (shore > -20) y = Math.min(ROAD_Y - 0.35, -4 + shore * 0.55) + Math.max(0, Math.min(46, (out - 170) * 0.16)) * ss01((shore + 10) / 120); }
    p.setY(i, y);
  }
  g.computeVertexNormals(); const guv = g.attributes.uv; for (let i = 0; i < guv.count; i++) guv.setXY(i, p.getX(i), p.getZ(i));
  const earth = patch(new THREE.MeshStandardMaterial({ map: tex.rockface_c, color: '#5d5a4c', roughness: 1 }), { color: 'diffuseColor.rgb*=.45+.7*fbm(vW.xz*.05);' });
  const land = new THREE.Mesh(g, earth); land.layers.set(1); land.receiveShadow = true; group.add(land);

  return { group, road };
}
