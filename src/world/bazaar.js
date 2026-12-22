// The night market: eighteen stalls, one for each skill, and the street of old buildings behind them.
import * as THREE from 'three';
import { patch, U } from './air.js';
import { L, S, at, frame, ROAD_Y } from './route.js';
import { box, cyl, join, stand, inside_, instanced, canvas, tint } from './build.js';
import { rng } from './scatter.js';
import { NOISE, AIR_PARS } from './glsl.js';
import { COLS, ROWS, SIGNS, paintShop } from './shops.js';

const AIR = NOISE + AIR_PARS;

const NEON = ['#e6f75f', '#ff4f8b', '#3fe0ff', '#ffb638', '#ff5a3c', '#b98cff', '#57ffa5'];

function atlas(cols, rows, cw, ch, n, draw) { return canvas(cols * cw, rows * ch, (x) => { for (let i = 0; i < n; i++) { x.save(); x.translate((i % cols) * cw, Math.floor(i / cols) * ch); x.beginPath(); x.rect(0, 0, cw, ch); x.clip(); draw(x, i, cw, ch); x.restore(); } }); }
const cell = (cols, rows, i) => [(i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows, 1 / cols, 1 / rows];
function fit(x, text, max, size, font, weight = 800) { do { x.font = `${weight} ${size}px ${font}`; size -= 2; } while (x.measureText(text).width > max && size > 10); return size + 2; }

/** Emissive atlas material. `night` scales with darkness, `day` is what is left in daylight. */
export function signMaterial(map, { night = 2.4, day = 0.25, flicker = 0, side = THREE.FrontSide } = {}) {
  return new THREE.ShaderMaterial({
    side, uniforms: { ...U, map: { value: map }, uGain: { value: new THREE.Vector3(night, day, flicker) } },
    vertexShader: `attribute vec4 aUv; varying vec2 v; varying vec3 vW; varying float vI; void main(){ v=aUv.xy+uv*aUv.zw; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; vI=fract(instanceMatrix[3].x*.731+instanceMatrix[3].z*.317); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${AIR}
      uniform sampler2D map; uniform vec3 uGain; uniform float uNight; varying vec2 v; varying vec3 vW; varying float vI;
      void main(){ vec3 c=texture2D(map,v).rgb; float g=mix(uGain.y,uGain.x,uNight); float fl=step(.82,vI)*uGain.z; g*=1.-fl*step(.5,fract(sin(floor(uTime*11.+vI*40.))*437.5))*step(.7,fract(uTime*.23+vI)); vec3 o=c*g+c*c*g*.6; o=throughAir(machineVision(o,vW),vW); gl_FragColor=vec4(o,1.); }`,
  });
}

export function createBazaar(tex, skills, fonts, quality) {
  const group = new THREE.Group(), R = rng(21), lights = [];
  const B0 = S.bazaarIn, B1 = S.bazaarOut;

  // ---------------------------------------------------------------- stalls
  const n = skills.length, gap = (B1 - B0 - 10) / (n - 1), stalls = [];
  for (let i = 0; i < n; i++) stalls.push({ s: B0 + 5 + i * gap, side: i % 2 ? 1 : -1, d: i % 2 ? 2.7 : -11.3, i });
  const wood = '#4a3524', parts = [];
  for (const [x, z, h] of [[-1.55, 1.15, 2.55], [1.55, 1.15, 2.55], [-1.55, -1.1, 2.9], [1.55, -1.1, 2.9]]) parts.push(cyl(0.035, 0.04, h, x, h / 2, z, wood, 0, 6));
  parts.push(box(3.1, 0.07, 1.25, 0, 0.86, 0.35, '#5b4029'), box(3.1, 0.8, 0.03, 0, 0.45, 0.96, '#ffffff', 1), box(0.03, 0.8, 1.2, -1.53, 0.45, 0.35, '#ffffff', 1), box(0.03, 0.8, 1.2, 1.53, 0.45, 0.35, '#ffffff', 1));
  parts.push(box(3.1, 0.05, 0.4, 0, 1.2, -0.45, '#4a3524'), box(3.1, 0.05, 0.4, 0, 1.62, -0.75, '#4a3524'));
  // crates, jars and sacks: little coloured goods in rows
  const goods = ['#d9542b', '#e0a92e', '#6f9e3f', '#b8322e', '#e7d8b0', '#8c5a2b', '#c9c03a', '#7a3d62'];
  for (let k = 0; k < 7; k++) { const x = -1.3 + k * 0.43; parts.push(box(0.36, 0.16, 0.5, x, 0.98, 0.55, '#6b4a2c')); for (let a = 0; a < 5; a++) { const g = new THREE.IcosahedronGeometry(0.066 + 0.014 * R(), quality.low ? 0 : 1); g.translate(x - 0.1 + (a % 2) * 0.19, 1.1 + (a > 3 ? 0.1 : 0), 0.4 + Math.floor(a / 2) * 0.16); parts.push(tint(g, goods[k % goods.length], 0)); } }
  for (let k = 0; k < 9; k++) parts.push(cyl(0.09, 0.09, 0.3, -1.3 + k * 0.32, 1.38, -0.45, goods[(k * 3) % 8], 0, 8), cyl(0.08, 0.08, 0.26, -1.3 + k * 0.32, 1.78, -0.75, goods[(k * 5) % 8], 0, 8));
  for (let k = 0; k < 10; k++) parts.push(box(0.14, 0.5 + 0.2 * R(), 0.02, -1.4 + k * 0.31, 2.2, 0.95, goods[(k * 7) % 8])); // hanging packets
  // canopy, sagging between its poles, with a scalloped edge
  const can = new THREE.PlaneGeometry(3.7, 3.0, 12, 8); { const p = can.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = (y + 1.5) / 3; p.setXYZ(i, x, 2.95 - k * 0.42 - 0.12 * (1 - (x / 1.85) ** 2) * Math.sin(Math.PI * k), -1.35 + k * 3.0); } can.computeVertexNormals(); }
  parts.push(tint(can, '#ffffff', 2));
  const val = new THREE.PlaneGeometry(3.7, 0.36, 24, 1); { const p = val.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (y < 0) p.setY(i, y + 0.12 * Math.abs(Math.sin(x * 4.2))); } val.translate(0, 2.36, 1.66); val.computeVertexNormals(); }
  parts.push(tint(val, '#ffffff', 2));
  for (const x of [-0.95, 0, 0.95]) parts.push(tint(new THREE.SphereGeometry(0.07, 8, 6).translate(x, 2.15, 1.15), '#fff0c8', 3));
  const stallMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), {
    vPars: 'attribute float kind; varying float vK; varying vec3 vT; varying vec3 vL;',
    vertex: 'vK=kind; vL=position;\n#ifdef USE_INSTANCING_COLOR\n vT=instanceColor.rgb;\n#else\n vT=vec3(.6,.1,.1);\n#endif',
    fPars: 'varying float vK; varying vec3 vT; varying vec3 vL; uniform float uNight;',
    color: 'vec3 base_=vColor.rgb/max(vT,vec3(.001)); if(vK>.5&&vK<2.5){ float st=step(.5,fract(vL.x*1.62)); base_=vK>1.5?mix(vT,vec3(.82,.79,.7),st):vT*.55; } diffuseColor.rgb=base_*(vK>2.5?1.:(.7+.4*vnoise(vL.xz*9.)));',
    // Warm light under each canopy, from its own bulbs.
    emit: '{ float under=smoothstep(2.9,2.2,vL.y)*smoothstep(-1.6,.6,vL.z); vec3 b=vec3(1.,.66,.34); if(vK>2.5) totalEmissiveRadiance+=b*24.*uNight; else totalEmissiveRadiance+=diffuseColor.rgb*b*uNight*(under*2.1+(vK>1.5?.5:0.)); }',
  });
  const cloth = ['#8c2226', '#24507c', '#2a6248', '#a86f1c', '#5c2c62', '#8f3a28', '#235a60'];
  const stallMesh = instanced(join(parts), stallMat, stalls.map((t) => ({ m: stand(t.s, t.d, t.side < 0 ? 0.17 : 0, t.side), c: cloth[t.i % cloth.length] })), { cast: true, color: true, layer: quality.low ? 1 : 0 }); stallMesh.frustumCulled = false; group.add(stallMesh);

  // ---------------------------------------------------------------- one neon sign for each skill
  const cols = 2, rows = Math.ceil(n / cols), cw = 512, ch = 170;
  const neon = atlas(cols, rows, cw, ch, n, (x, i, w, h) => {
    const col = NEON[i % NEON.length], box_ = i % 3 === 1, text = skills[i];
    x.fillStyle = box_ ? col : '#07080c'; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (box_) { x.fillStyle = 'rgba(0,0,0,.16)'; for (let k = 0; k < h; k += 6) x.fillRect(0, k, w, 1); x.fillStyle = '#0c120c'; fit(x, text, w - 60, 92, fonts.display); x.fillText(text, w / 2, h / 2 + 5); x.strokeStyle = '#0c120c'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20); }
    else {
      fit(x, text, w - 84, 84, fonts.neon, 400); x.shadowColor = col; x.strokeStyle = col; x.lineWidth = 5; x.shadowBlur = 26; x.beginPath(); x.roundRect(16, 16, w - 32, h - 32, 26); x.stroke(); x.shadowBlur = 8; x.stroke();
      x.shadowBlur = 34; x.fillStyle = col; x.fillText(text, w / 2, h / 2 + 4); x.shadowBlur = 14; x.fillText(text, w / 2, h / 2 + 4); x.shadowBlur = 0; x.globalAlpha = 0.78; x.fillStyle = '#ffffff'; x.fillText(text, w / 2, h / 2 + 4); x.globalAlpha = 1;
    }
  });
  const plate = new THREE.BoxGeometry(3.35, 1.11, 0.12); // the sign face uses the atlas on every side; the rim is too thin to notice
  const signs = stalls.map((t) => ({ m: stand(t.s, t.side < 0 ? t.d + 1.55 : t.d - 1.35, t.side < 0 ? 3.62 : 3.45, t.side, t.side < 0 ? -1.12 : 1.12), uv: cell(cols, rows, t.i) }));
  const signMesh = instanced(plate, signMaterial(neon, { night: 2.1, day: 0.35, flicker: 0.55 }), signs, { uv: true, receive: false }); signMesh.frustumCulled = false; group.add(signMesh);
  const v = new THREE.Vector3();
  for (const t of stalls) { at(t.s, t.side < 0 ? t.d + 2.2 : t.d - 2.2, 3.0, v); lights.push({ s: t.s, p: v.clone(), c: new THREE.Color(NEON[t.i % NEON.length]).lerp(new THREE.Color('#ffb36b'), 0.35), i: 46, r: 17 }); }

  // ---------------------------------------------------------------- buildings
  const mass = [], win = [], bal = [], ac = [], shop = [], fascia = [], awn = [], tank = [], blade = [];
  // Deal the shops out like cards, so a street never has the same one twice in a row.
  let deck = []; const nextShop = () => { if (!deck.length) { deck = SIGNS.map((_, i) => i); for (let i = 15; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } } return deck.pop(); };
  const roofs = [], roofAt = (s, side) => roofs.find((q) => q.side === side && s >= q.a && s <= q.b)?.H ?? 0;
  const pastel = ['#b9a58a', '#8aa79a', '#c08f73', '#a7967f', '#8d93a8', '#c2a95f', '#a87a74', '#93a68a', '#b7b0a2'];
  const build = (s, side, w, floors, front, opts = {}) => {
    const M = stand(s, side * front, 0.1, side), H = 3.9 + (floors - 1) * 3.3 + 0.8, depth = 11 + R() * 3, tone = pastel[Math.floor(R() * pastel.length)];
    mass.push({ m: inside_(M, 0, H / 2, -depth / 2, w, H, depth), c: tone });
    const nc = Math.max(2, Math.floor(w / 3)), cx = (c) => (c - (nc - 1) / 2) * (w / nc), bc = R() < 0.55 ? Math.floor(R() * nc) : -1;
    for (let c = 0; c < nc; c++) {
      for (let k = 1; k < floors; k++) {
        const y = 3.9 + (k - 1) * 3.3 + 1.45, lit = R() < 0.46, hot = R();
        win.push({ m: inside_(M, cx(c), y, 0), c: lit ? (hot < 0.5 ? new THREE.Color(1, 0.62, 0.3) : hot < 0.72 ? new THREE.Color(0.75, 0.92, 1) : new THREE.Color(1, 0.82, 0.55)).multiplyScalar(0.18 + R() * 0.42) : new THREE.Color(0.012, 0.014, 0.018) });
        if (c === bc || R() < 0.16) bal.push({ m: inside_(M, cx(c), y - 1.28, 0), c: tone });
        else if (R() < 0.4) ac.push({ m: inside_(M, cx(c) + 0.75, y - 1.05, 0.22) });
      }
    }
    roofs.push({ side, a: s - w / 2, b: s + w / 2, H });
    const ns = Math.max(1, Math.floor(w / 3.4));
    for (let c = 0; c < ns; c++) {
      const x = (c - (ns - 1) / 2) * (w / ns), what = nextShop(), closed = R() < (opts.dark ? 0.6 : 0.2);
      shop.push({ m: inside_(M, x, 1.45, 0.06), uv: cell(COLS, ROWS, closed ? 16 + Math.floor(R() * 4) : what) });
      fascia.push({ m: inside_(M, x, 3.24, 0.2), uv: cell(2, 8, what) });
      if (R() < 0.5) awn.push({ m: inside_(M, x, 2.42, 0.1), c: cloth[Math.floor(R() * cloth.length)] }); // hung under the sign, not across it
    }
    if (R() < 0.8 && !opts.under) tank.push({ m: inside_(M, (R() - 0.5) * w * 0.6, H + 0.75, -2 - R() * 4) });
    if (opts.blade) blade.push({ m: inside_(M, -w / 2 + 0.6, 5.6 + R() * 2.6, 1.0).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 * (side < 0 ? -1 : 1) + (side < 0 ? 0.28 : -0.28))), uv: cell(4, 2, blade.length % 8) });
    return H;
  };
  const low = [S.stop1, S.stop2, S.stop3].map((s) => [s - 18, s + 26]);
  for (let s = S.tunnelOut + 24; s < S.cityOut - 6;) { const w = 9 + R() * 6, mid = s + w / 2; const under = low.some(([a, b]) => mid > a && mid < b); build(mid, -1, w - 0.35, under ? 1 : 2 + Math.floor(R() * 3.4), 14, { blade: !under && R() < 0.5, under }); s += w; }
  for (let s = B0 - 8; s < B1 + 4;) { const w = 8 + R() * 5; build(s + w / 2, 1, w - 0.35, 2 + Math.floor(R() * 2.6), 14.6, { blade: R() < 0.5, dark: R() < 0.3 }); s += w; }

  const stain = 'float s1=fbm(vec2(vW.x*.9+vW.z*.9,vW.y*.10)); float s2=fbm(vec2(vW.x*.3-vW.z*.3,vW.y*.5)+7.); diffuseColor.rgb*=mix(.42,1.08,smoothstep(.22,.62,s1*.65+s2*.4)); diffuseColor.rgb*=mix(.6,1.,smoothstep(3.6,6.2,vW.y));';
  const plaster = patch(new THREE.MeshStandardMaterial({ map: tex.plaster_c, normalMap: tex.plaster_n, roughness: 0.9 }), {
    vPars: 'varying vec3 vSc; varying vec3 vP0; varying vec3 vB;', vertex: 'vSc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vP0=position*vSc; vB=normal;',
    fPars: 'varying vec3 vSc; varying vec3 vP0; varying vec3 vB; uniform float uNight,uWet;',
    color: `{ vec2 q=abs(vB.y)>.5?vP0.xz:abs(vB.x)>.5?vP0.zy:vP0.xy; vec3 tx=texture2D(map,q*.28).rgb; diffuseColor.rgb=vColor.rgb*(tx*1.15+.12); } { ${stain} }
      float lv=fract((vW.y-3.7-3.9)/3.3); diffuseColor.rgb*=mix(.72,1.,smoothstep(.0,.03,lv)*smoothstep(1.,.97,lv));`,
    // The street's glow on the lower walls.
    emit: 'totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(1.,.52,.26),vec3(.9,.36,.75),vnoise(vW.xz*.09))*uNight*(.34*smoothstep(15.,3.6,vW.y)+.05);',
  });
  const unit = new THREE.BoxGeometry(1, 1, 1);
  // On phones the mirror only shows what glows.
  const dull = quality.low ? { layer: 1 } : {};
  const add = (geo, mat, list, o) => { if (!list.length) return null; const m = instanced(geo, mat, list, o); m.frustumCulled = false; group.add(m); return m; };
  add(unit, plaster, mass, { color: true, cast: true });

  // windows: frame, sunshade, grille, glass
  const wp = [box(1.5, 1.8, 0.08, 0, 0, 0.03, '#b9b2a4'), box(1.8, 0.09, 0.62, 0, 1.0, 0.3, '#948c80'), box(1.6, 0.07, 0.2, 0, -0.93, 0.1, '#8d857a')];
  const pane = tint(new THREE.PlaneGeometry(1.26, 1.56).translate(0, 0, 0.085), '#ffffff', 1); wp.push(pane); for (const y of [-0.5, -0.17, 0.17, 0.5]) wp.push(box(1.26, 0.025, 0.02, 0, y, 0.12, '#20201e')); wp.push(box(0.05, 1.56, 0.03, 0, 0, 0.11, '#3a352e'));
  const winMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), {
    vPars: 'attribute float kind; varying float vK; varying vec3 vT; varying vec2 vQ; varying float vI;', vertex: 'vK=kind; vT=instanceColor.rgb; vQ=position.xy; vI=fract(instanceMatrix[3].x*.37+instanceMatrix[3].y*.71+instanceMatrix[3].z*.13);',
    fPars: 'varying float vK; varying vec3 vT; varying vec2 vQ; varying float vI; uniform float uNight;',
    color: `vec3 b_=vColor.rgb/max(vT,vec3(.001)); diffuseColor.rgb=vK>.5?vec3(.03,.035,.04):b_*.6; if(vK<.5){ ${stain} }`,
    rough: 'if(vK>.5) roughnessFactor=.12;',
    emit: 'if(vK>.5){ float cur=step(.5,vI)*smoothstep(.02,.05,abs(fract(vQ.x*5.+vI*9.)-.5))*.5; float fall=mix(.25,1.25,smoothstep(-.9,.9,vQ.y)); float side=1.-.75*smoothstep(.22,.5,abs(vQ.x)-.1*step(.35,vI)); totalEmissiveRadiance+=vT*uNight*fall*side*(1.-cur*.6)*1.5; } else totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.56,.3)*uNight*.1;',
  });
  add(join(wp), winMat, win, { color: true, ...dull });
  const bp = [box(2.5, 0.14, 1.15, 0, 0, 0.58, '#8f877b'), box(2.5, 0.05, 0.05, 0, 1.0, 1.12, '#2c2a28'), box(0.05, 0.05, 1.1, -1.22, 1.0, 0.56, '#2c2a28'), box(0.05, 0.05, 1.1, 1.22, 1.0, 0.56, '#2c2a28')]; for (let i = -11; i <= 11; i++) bp.push(box(0.025, 0.95, 0.025, i * 0.108, 0.53, 1.12, '#2c2a28')); bp.push(box(0.5, 0.45, 0.02, -0.6, 0.72, 1.17, '#a8483c'), box(0.42, 0.6, 0.02, 0.2, 0.66, 1.17, '#d8c48a'), box(0.36, 0.4, 0.02, 0.8, 0.76, 1.17, '#3e6f8f'));
  const plain = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), { fPars: 'uniform float uNight;', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.56,.3)*uNight*.12;' });
  add(join(bp), plain, bal, { cast: true, ...dull });
  add(join([box(0.85, 0.58, 0.34, 0, 0, 0, '#c9c5bb'), box(0.46, 0.46, 0.02, -0.1, 0, 0.18, '#2b2d2d'), box(0.9, 0.04, 0.4, 0, -0.31, 0, '#4b4b48')]), plain, ac, dull);
  add(join([cyl(0.75, 0.75, 1.5, 0, 0, 0, '#121212', 0, 14), cyl(0.3, 0.74, 0.25, 0, 0.87, 0, '#161616', 0, 14)]), plain, tank, dull);
  const aw = new THREE.PlaneGeometry(3.1, 1.3, 1, 1); aw.rotateX(-1.12); aw.translate(0, 0.1, 0.62);
  add(tint(aw, '#ffffff', 2), patch(new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), { vPars: 'varying float vX;', vertex: 'vX=position.x;', fPars: 'varying float vX; uniform float uNight;', color: 'diffuseColor.rgb=mix(vColor.rgb,vec3(.75,.72,.65),step(.5,fract(vX*1.8)));', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.6,.32)*uNight*.5;' }), awn, { color: true });

  // shop fronts: each is a flat opening, but the shader traces a room behind it, so shelves slide past the counter as you drive by
  const shops = atlas(COLS, ROWS, 384, 358, 20, (x, i, w, h) => paintShop(x, i, w, h, fonts));
  const roomMat = new THREE.ShaderMaterial({
    uniforms: { ...U, map: { value: shops } },
    vertexShader: 'attribute vec4 aUv; varying vec2 v; varying vec3 vW,vP,vD; varying float vI; flat varying vec4 vC; void main(){ v=uv; vC=aUv; vec4 w=instanceMatrix*vec4(position,1.); vW=w.xyz; vP=position; vD=position-(inverse(instanceMatrix)*vec4(cameraPosition,1.)).xyz; vI=fract(instanceMatrix[3].x*.731+instanceMatrix[3].z*.317); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${AIR}
      uniform sampler2D map; uniform float uNight; varying vec2 v; varying vec3 vW,vP,vD; varying float vI; flat varying vec4 vC;
      vec3 shelf(vec2 q){ q=clamp(q,.012,.988); return pow(texture2D(map,vC.xy+q*vC.zw).rgb,vec3(1.)); }
      void main(){
        float kind=floor(vC.x*4.+.5)+4.*floor((1.-vC.y-vC.w)*5.+.5); // which picture this is
        bool shut=kind>15.5; bool cool=kind==3.||kind==8.||kind==11.||kind==12.||kind==14.; bool open_=kind==10.||kind==11.||kind==14.;
        vec3 o;
        if(shut){ vec3 c=shelf(v); o=c*(.05+uNight*.13)*vec3(1.,.74,.54)+c*.04; o*=.6+.4*smoothstep(.0,.25,v.y); }
        else {
          vec3 d=normalize(vD), p=vP; vec3 R=vec3(1.45,1.35,2.5);
          float tx=((d.x>0.?R.x:-R.x)-p.x)/(abs(d.x)<1e-4?1e-4:d.x), ty=((d.y>0.?R.y:-R.y)-p.y)/(abs(d.y)<1e-4?1e-4:d.y), tz=(-R.z-p.z)/min(d.z,-1e-3);
          float t=min(tz,min(tx,ty)); vec3 h=p+d*t; vec3 n; vec3 alb; float em=0.;
          if(t==tz){ n=vec3(0.,0.,1.); alb=shelf(h.xy/(R.xy*2.)+.5); }
          else if(t==tx){ n=vec3(-sign(d.x),0.,0.); alb=shelf(vec2(fract(-h.z/2.9+vI),h.y/(R.y*2.)+.5))*.7; }
          else if(d.y<0.){ n=vec3(0.,1.,0.); vec2 q=floor(h.xz*2.2); alb=mix(vec3(.16,.13,.10),vec3(.26,.23,.19),mod(q.x+q.y,2.)); }
          else { n=vec3(0.,-1.,0.); alb=vec3(.42,.38,.32); em=smoothstep(.09,.05,abs(h.x))*step(-2.1,h.z)*step(h.z,-.4); }
          float lit_=(kind==3.||kind==12.||kind==14.)?step(.5,-h.z)*pow(max(alb.r,max(alb.g,alb.b)),2.)*1.5:0.; // screens and bulbs glow by themselves
          // The counter, with rounded things standing on it
          float tc=(-.62-p.z)/min(d.z,-1e-3); vec3 hc=p+d*tc;
          if(!open_&&tc>0.&&tc<t){ float cx=hc.x*6.+vI*40.; float id=floor(cx); float u=(fract(cx)-.5)*2.3; float tall=(.07+.12*h11(id))*step(.4,h11(id+9.)); float stuff=-.42+tall*sqrt(max(1.-u*u,0.));
            if(hc.y<stuff){ h=hc; n=vec3(0.,0.,1.); em=0.; lit_=0.; if(hc.y<-.42){ alb=mix(vec3(.20,.12,.07),vec3(.09,.15,.12),step(.5,vI))*(.75+.25*step(.05,abs(fract(hc.x*1.3)-.5))); alb=mix(alb,vec3(.34,.27,.19),step(-.47,hc.y)); } else alb=mix(vec3(.50,.30,.12),mix(vec3(.45,.43,.40),vec3(.34,.12,.08),h11(id+5.)),step(.45,h11(id+3.)))*(1.-.45*abs(u)); } }
          vec3 L=vec3(0.,1.22,-1.1)-h; float l2=dot(L,L); float nl=max(dot(n,normalize(L)),0.)*.8+.2;
          vec3 lamp=cool?vec3(.78,.92,1.):kind==15.?vec3(1.,.78,.42):vI<.65?vec3(1.,.64,.33):vec3(1.,.84,.62);
          float ao=smoothstep(0.,.5,R.x-abs(h.x))*.5+.5; ao*=smoothstep(-.1,.45,h.y+R.y)*.4+.6;
          o=alb*lamp*nl*ao*1.5/(l2*.55+.35)+lamp*em*3.2+alb*lit_;
          o*=(.18+uNight*2.2);
          // glass reflections at a glancing angle
          float f=pow(1.-abs(d.z),4.)*.35; o=mix(o,airColor(reflect(normalize(vW-cameraPosition),vec3(0.,1.,0.)))*.5,f);
        }
        o=throughAir(machineVision(o,vW),vW); gl_FragColor=vec4(o,1.);
      }`,
  });
  add(new THREE.PlaneGeometry(2.9, 2.7), roomMat, shop, { uv: true, receive: false });
  const fa = atlas(2, 8, 512, 128, 16, (x, i, w, h) => { const [t, bg, fg] = SIGNS[i]; x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; fit(x, t, w - 60, 84, /[ऀ-ॿ]/.test(t) ? fonts.hindi : fonts.display); x.fillText(t, w / 2, h / 2 + 4); x.strokeStyle = fg; x.globalAlpha = 0.6; x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16); });
  add(new THREE.BoxGeometry(3.1, 0.78, 0.2), signMaterial(fa, { night: 0.95, day: 0.2, flicker: 0.4 }), fascia, { uv: true, receive: false });
  const tall = [['होटल', 0], ['CHAI', 1], ['CINEMA', 2], ['24 HRS', 3], ['जूस', 4], ['DISCO', 5], ['LASSI', 6], ['GYM', 0]];
  const ba = atlas(4, 2, 256, 512, 8, (x, i, w, h) => { const [t, c] = tall[i], col = NEON[c]; x.fillStyle = '#08080b'; x.fillRect(0, 0, w, h); x.shadowColor = col; x.shadowBlur = 24; x.strokeStyle = col; x.lineWidth = 7; x.beginPath(); x.roundRect(22, 18, w - 44, h - 36, 30); x.stroke(); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; const hi = /[ऀ-ॿ]/.test(t); if (hi) { x.save(); x.translate(w / 2, h / 2); x.rotate(-Math.PI / 2); fit(x, t, h - 110, 150, fonts.hindi); x.fillText(t, 0, 8); x.restore(); } else { const st = (h - 90) / t.length; x.font = `800 ${Math.min(92, st * 0.95)}px ${fonts.display}`; [...t].forEach((k, q) => x.fillText(k, w / 2, 45 + st * (q + 0.5))); } });
  add(new THREE.BoxGeometry(1.3, 2.6, 0.16), signMaterial(ba, { night: 1.7, day: 0.3, flicker: 0.6 }), blade, { uv: true, receive: false });

  // ---------------------------------------------------------------- overhead: cables and festival lights
  const wires = [], bulbs = [], a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3(); const bulbCol = ['#ffcf8a', '#ffcf8a', '#ff6b5b', '#ffd23f', '#6bff9e', '#6bc8ff'];
  const hang = (pa, pb, sag, each) => { const N = 18; for (let i = 0; i < N; i++) for (const k of [i / N, (i + 1) / N]) { q.lerpVectors(pa, pb, k); q.y -= sag * 4 * k * (1 - k); wires.push(q.x, q.y, q.z); } if (each) { const len = pa.distanceTo(pb), m = Math.floor(len / each); for (let i = 1; i < m; i++) { const k = i / m; q.lerpVectors(pa, pb, k); q.y -= sag * 4 * k * (1 - k) + 0.06; bulbs.push({ m: new THREE.Matrix4().makeTranslation(q.x, q.y, q.z), c: new THREE.Color(bulbCol[Math.floor(R() * 6)]) }); } } };
  for (let s = B0 - 6; s < B1 + 4; s += 8.5) { at(s, -13.8, 5.6 + R(), a); at(s + (R() - 0.5) * 7, 14.4, 5.4 + R(), b); hang(a.clone(), b.clone(), 0.9 + R() * 0.5, 0.62); }
  for (let s = B0 - 14; s < S.cityOut - 10; s += 9) {
    const e = s + 8 + R() * 8, right = s < B1 - 10, ha = roofAt(s, -1), hb = roofAt(e, right ? 1 : -1); if (Math.min(ha, hb) < 7) continue;
    at(s, -13.9, Math.min(ha - 0.6, 7.6 + R() * 2.5), a); at(e, right ? 14.4 : -13.9, Math.min(hb - 0.6, 7.2 + R() * 3), b);
    hang(a.clone(), b.clone(), 0.7 + R(), 0); hang(a.clone().setY(a.y - 0.3), b.clone().setY(b.y - 0.35), 1.0 + R(), 0);
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#0a0a0c', transparent: true, opacity: 0.8, fog: false })); wl.frustumCulled = false; wl.layers.set(1); group.add(wl);
  const bulbMat = new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: 'varying vec3 vC; varying float vP; void main(){ vC=instanceColor; vP=instanceMatrix[3].x+instanceMatrix[3].z; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 vC; varying float vP; uniform float uNight,uTime; uniform vec4 uScan; void main(){ float tw=.75+.25*sin(uTime*3.+vP*3.); gl_FragColor=vec4(vC*(.1+uNight*11.*tw)*(1.-uScan.x),1.); }' });
  const bm = add(new THREE.IcosahedronGeometry(0.07, quality.low ? 0 : 1), bulbMat, bulbs, { color: true, receive: false });

  // ---------------------------------------------------------------- a flex banner across the road, welcoming whoever comes
  const bannerCanvas = document.createElement('canvas'); bannerCanvas.width = 2048; bannerCanvas.height = 384;
  const paint = (who) => {
    const x = bannerCanvas.getContext('2d'), w = 2048, h = 384;
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffb31a'); g.addColorStop(1, '#ff8a00'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#8f1d24'; x.fillRect(0, 0, w, 26); x.fillRect(0, h - 26, w, 26);
    for (let i = 0; i < 40; i++) { x.fillStyle = i % 2 ? '#e8c21a' : '#f07d12'; x.beginPath(); x.arc(26 + i * 51.6, 13, 15, 0, 7); x.fill(); x.beginPath(); x.arc(26 + i * 51.6, h - 13, 15, 0, 7); x.fill(); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#7a0f16';
    fit(x, 'स्वागत है', 420, 150, fonts.hindi, 400); x.fillText('स्वागत है', 270, h * 0.54);
    x.fillStyle = '#7a0f16'; x.fillRect(520, 70, 8, h - 140);
    const line = `WELCOME, ${who}`; fit(x, line, 1400, 150, fonts.display); x.fillText(line, 1290, h * 0.47);
    x.font = `600 40px ${fonts.body}`; x.fillStyle = '#5a0a10'; x.fillText('from everyone at the night market', 1290, h * 0.8);
    bannerTex.needsUpdate = true;
  };
  const bannerTex = new THREE.CanvasTexture(bannerCanvas); bannerTex.colorSpace = THREE.SRGBColorSpace; bannerTex.anisotropy = 8;
  paint('TRAVELLER');
  const bw = 12.4, bh = 2.33, bs = B0 + 10, bg = new THREE.PlaneGeometry(bw, bh, 24, 4);
  const banner = new THREE.Mesh(bg, patch(new THREE.MeshStandardMaterial({ map: bannerTex, emissiveMap: bannerTex, emissive: '#ffffff', emissiveIntensity: 0.06, roughness: 0.8, side: THREE.DoubleSide }), {
    vertex: '{ float k=(position.x+6.2)/12.4; transformed.z+=sin(uTime*1.6+position.x*.5)*.12*sin(3.1416*k)+sin(uTime*2.3+position.y*2.)*.03; transformed.y-=.25*sin(3.1416*k); }',
    fPars: 'uniform float uNight;', emit: 'totalEmissiveRadiance*=.3+uNight*2.2;',
  }));
  banner.matrixAutoUpdate = false; banner.matrix.copy(stand(bs, -6.3, 6.6, -1, -Math.PI / 2)); banner.frustumCulled = false; group.add(banner);
  { const a = new THREE.Vector3(), b = new THREE.Vector3(), e = new THREE.Vector3(); for (const [y, side] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) { e.set(side * bw / 2, y * bh / 2 - (y < 0 ? 0.25 : 0), 0).applyMatrix4(banner.matrix); a.copy(e); at(bs, side < 0 ? -13.8 : 0, e.y - ROAD_Y + (y > 0 ? 0.6 : 0.2), b); hang(a, b, 0.25, 0); } wg.attributes.position.needsUpdate = true; }

  return { group, lights, stalls, greet(city) { const c = String(city ?? '').normalize('NFC').replace(/[^\p{L}\p{M} .'-]/gu, '').trim().toUpperCase().slice(0, 22); paint(c || 'TRAVELLER'); } };
}
