// Weather, traffic, and the fireworks at the end.
import * as THREE from 'three';
import { U, patch } from './air.js';
import { at, L, S, yaw, ROAD_Y, frame, bend } from './route.js';
import { rng } from './scatter.js';
import { bake } from './roadside.js';

export function createRain(count) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const R = rng(3), a = new Float32Array(count * 4); for (let i = 0; i < count; i++) a.set([R(), R(), R(), R()], i * 4); g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...U },
    vertexShader: /* glsl */`attribute vec4 aA; varying float vA; varying float vY; uniform float uTime,uRain;
      void main(){ vec3 box=vec3(34.,15.,34.); vec3 p=aA.xyz*box; p.y-=uTime*(13.+aA.w*5.); p.x-=uTime*1.6; vec3 c=cameraPosition-box*vec3(.5,.35,.5); p=c+mod(p-c,box);
        vec3 dir=normalize(vec3(-.11,-1.,.02)); vec3 toC=normalize(cameraPosition-p); vec3 side=normalize(cross(dir,toC)); vY=position.y; vec3 w=p+side*position.x*.013-dir*position.y*(.45+.5*aA.w); float d=length(cameraPosition-p); vA=smoothstep(0.8,4.,d)*smoothstep(18.,7.,d)*step(aA.w,uRain); w.y=max(w.y,${ROAD_Y.toFixed(1)}); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: 'varying float vA,vY; uniform float uNight; uniform vec4 uScan; void main(){ float a=smoothstep(0.,.3,vY)*smoothstep(1.,.5,vY); gl_FragColor=vec4(vec3(.75,.82,1.)*a*vA*.20*(1.-.7*uScan.x),1.); }',
  })); m.frustumCulled = false; m.layers.set(1); m.renderOrder = 6;
  return m;
}

/** Cars on the road: coming the other way, and overtaking on our side. */
export function createTraffic(models, vehicleMaterial, quality) {
  const group = new THREE.Group(), R = rng(31), toward = quality.low ? 6 : 12, along = quality.low ? 3 : 6, n = toward + along, dummy = new THREE.Object3D(), p = new THREE.Vector3();
  const carG = bake(models.car.scene.getObjectByName('body')), carM = models.car.scene.getObjectByName('body').material;
  const body = patch(new THREE.MeshStandardMaterial({ map: carM.map, normalMap: carM.normalMap, roughnessMap: carM.roughnessMap, metalnessMap: carM.metalnessMap, metalness: 0.75, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 1.5 }), { color: '{ float gr=step(diffuseColor.r*1.5,diffuseColor.g)*step(diffuseColor.b*1.5,diffuseColor.g); diffuseColor.rgb=mix(diffuseColor.rgb,vColor.rgb,gr); }' });
  const cars = new THREE.InstancedMesh(carG, body, n); cars.castShadow = true; cars.frustumCulled = false; cars.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  const tints = ['#c9a21c', '#e8e4d8', '#7d1f22', '#22313d', '#c9a21c', '#3d4b3a', '#b9bcc0', '#c9a21c', '#17181a', '#e8e4d8', '#22313d'].map((c) => new THREE.Color(c)); for (let i = 0; i < n; i++) cars.setColorAt(i, tints[(i * 7) % tints.length]);
  // head and tail lamps as glowing points
  const lampG = new THREE.BufferGeometry(), lp = new Float32Array(n * 4 * 3), lc = new Float32Array(n * 4 * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) lc.set(k < 2 ? [1, 0.86, 0.62] : [1, 0.05, 0.03], (i * 4 + k) * 3);
  lampG.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lampG.setAttribute('color', new THREE.BufferAttribute(lc, 3));
  const lamps = new THREE.Points(lampG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uPx: { value: 1 } }, vertexShader: 'attribute vec3 color; varying vec3 vC; uniform float uPx; void main(){ vC=color; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=min(uPx*340./-m.z,uPx*90.); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec3 vC; uniform float uNight; uniform vec4 uScan; void main(){ float r=length(gl_PointCoord-.5); float a=pow(smoothstep(.5,0.,r),3.); gl_FragColor=vec4(vC*a*(.15+uNight*3.4)*(1.-uScan.x),1.); }' })); lamps.frustumCulled = false;
  group.add(cars, lamps);
  const list = [...Array.from({ length: toward }, (_, i) => ({ s: (i / toward) * L + R() * 40, v: -(7 + R() * 5), d: R() < 0.5 ? 2.9 : 6.8 })),
    ...Array.from({ length: along }, (_, i) => ({ s: (i / along) * L + R() * 60, v: 9 + R() * 5, d: -2.9 }))];
  const inMarket = (s) => s > S.bazaarIn - 26 && s < S.bazaarOut + 8;
  const q = new THREE.Vector3();
  return {
    group, cars, setPx(v) { lamps.material.uniforms.uPx.value = v; },
    /** Where the cars on our side are at time t, as road positions. */
    ours(t) { return list.filter((c) => c.v > 0).map((c) => ({ s: (((c.s + t * c.v) % L) + L) % L, d: c.d, v: c.v })).filter((c) => !inMarket(c.s) && !(c.s > S.tunnelIn - 10 && c.s < S.tunnelOut + 10)); }, // the ones drawn
    /** Those coming the other way run down the road as time passes; those on our side run up it. */
    update(t, night) {
      list.forEach((c, i) => {
        let s = (((c.s + t * c.v) % L) + L) % L, hide = inMarket(s) || (s > S.tunnelIn - 10 && s < S.tunnelOut + 10);
        at(s, c.d, 0, p); dummy.position.copy(p); dummy.rotation.set(0, yaw(s) + (c.v < 0 ? Math.PI : 0), 0); dummy.scale.setScalar(hide ? 0.0001 : 1); dummy.updateMatrix(); cars.setMatrixAt(i, dummy.matrix);
        [[-0.62, 0.72, -2.1], [0.62, 0.72, -2.1], [-0.7, 0.72, 2.1], [0.7, 0.72, 2.1]].forEach((o, k) => { q.set(...o); if (hide) q.set(0, -50, 0); q.applyMatrix4(dummy.matrix); if (hide) q.set(0, -50, 0); q.toArray(lp, (i * 4 + k) * 3); });
      });
      cars.instanceMatrix.needsUpdate = true; lampG.attributes.position.needsUpdate = true;
    },
  };
}

/** Diwali over the bay. Every spark is placed by the shader from the clock alone. */
export function createFireworks(quality) {
  const bursts = quality.low ? 10 : 18, per = quality.low ? 110 : 200, N = bursts * per, R = rng(88), dir = new Float32Array(N * 4), org = new Float32Array(N * 4), col = new Float32Array(N * 3), c = new THREE.Color();
  const pal = ['#ffb638', '#ff4f6b', '#e6f75f', '#4fd8ff', '#ff8a3c', '#7dffb0', '#ffd27a'];
  for (let b = 0; b < bursts; b++) {
    const x = (R() - 0.5) * 340 - 20, z = -190 + R() * 220, y = 110 + R() * 90, t0 = b / bursts, size = 0.75 + R() * 0.6; c.set(pal[b % pal.length]); const c2 = new THREE.Color(pal[(b * 3 + 1) % pal.length]), two = R() < 0.4, heart = b % 7 === 2;
    for (let i = 0; i < per; i++) {
      const k = b * per + i; let dx, dy, dz;
      if (heart) { const a = (i / per) * Math.PI * 2; dx = (16 * Math.sin(a) ** 3) / 17; dy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17; dz = (R() - 0.5) * 0.12; }
      else { const u = R() * 2 - 1, a = R() * 6.2832, r = Math.sqrt(1 - u * u); dx = r * Math.cos(a); dy = u; dz = r * Math.sin(a); const m = 0.82 + R() * 0.2; dx *= m; dy *= m; dz *= m; }
      dir.set([dx, dy, dz, size], k * 4); org.set([x, y, z, t0], k * 4); (two && i % 2 ? c2 : c).toArray(col, k * 3);
    }
  }
  // Each spark is a glowing head (a point) and the streak it leaves (a line back to where it just was).
  const build = (copies) => {
    const n = N * copies, g = new THREE.BufferGeometry(), D = new Float32Array(n * 4), O = new Float32Array(n * 4), C = new Float32Array(n * 3), T = new Float32Array(n);
    for (let i = 0; i < N; i++) for (let c_ = 0; c_ < copies; c_++) { const k = i * copies + c_; D.set(dir.subarray(i * 4, i * 4 + 4), k * 4); O.set(org.subarray(i * 4, i * 4 + 4), k * 4); C.set(col.subarray(i * 3, i * 3 + 3), k * 3); T[k] = c_; }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aD', new THREE.BufferAttribute(D, 4)); g.setAttribute('aO', new THREE.BufferAttribute(O, 4)); g.setAttribute('aC', new THREE.BufferAttribute(C, 3)); g.setAttribute('aT', new THREE.BufferAttribute(T, 1));
    return g;
  };
  const uniforms = { uTime: U.uTime, uOn: { value: 0 }, uPx: { value: 1 } };
  const mat = (line) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: /* glsl */`attribute vec4 aD,aO; attribute vec3 aC; attribute float aT; varying vec3 vC; uniform float uTime,uOn,uPx;
      void main(){ float t=fract(uTime*.13+aO.w)*7.7; float e=t-1.5; // rise for a second and a half, then burst
        vec3 p=aO.xyz; float a;
        if(e<0.){ float k=clamp((t-aT*.10)/1.5,0.,1.); p.y=mix(4.,aO.y,1.-pow(1.-k,2.2)); p.x+=sin(k*9.+aO.w*40.)*.8; a=step(aD.y,-.97)*.9; vC=vec3(1.,.75,.4); }
        else { float q0=max(e-aT*(.10+.16*min(e,1.2)),0.); float q=1.-exp(-q0*1.55); p+=aD.xyz*aD.w*78.*q; p.y-=q0*q0*2.6; a=exp(-e*.85)*(1.1+.8*step(.62,fract(sin(dot(aD.xyz,vec3(12.9,78.2,37.7))+floor(e*14.))*43758.5))*step(1.2,e)); vC=mix(vec3(1.,.96,.88),aC,clamp(e*3.,0.,1.)); if(e<.12) a*=3.; }
        a*=smoothstep(7.2,3.8,t)*(1.-aT);
        vC*=a*uOn; vec4 m=viewMatrix*vec4(p,1.); gl_PointSize=uPx*clamp(1500./-m.z,1.4,4.2); gl_Position=projectionMatrix*m; if(uOn<.01) gl_Position=vec4(9.); }`,
    fragmentShader: line ? 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC*1.9,1.); }' : 'varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vC*pow(smoothstep(.5,0.,r),1.4)*7.5,1.); }',
  });
  const heads = new THREE.Points(build(1), mat(false)), tails = new THREE.LineSegments(build(2), mat(true)); heads.frustumCulled = tails.frustumCulled = false; heads.renderOrder = 3; tails.renderOrder = 2;
  const group = new THREE.Group(); group.add(heads, tails);
  return { group, set(on, px) { uniforms.uOn.value = on; uniforms.uPx.value = px; group.visible = on > 0.01; } };
}

/** A few real lights, handed to whatever is nearest. They fade out before they move, so nothing pops. */
export function createLights(scene, emitters, n) {
  const pool = Array.from({ length: n }, () => { const l = new THREE.PointLight('#fff', 0, 20, 2); scene.add(l); return l; });
  const ranked = emitters.map((e) => ({ e, q: 0 }));
  return {
    pool,
    update(x, y, z, night, boost) {
      for (const r of ranked) r.q = Math.hypot(r.e.p.x - x, r.e.p.y - y, r.e.p.z - z) / r.e.r;
      ranked.sort((a, b) => a.q - b.q);
      const cut = Math.min(ranked[n]?.q ?? 9, 2.2);
      pool.forEach((l, i) => { const r = ranked[i]; if (!r) { l.intensity = 0; return; } const k = Math.max(0, Math.min(1, (cut - r.q) / (cut * 0.4))); l.position.copy(r.e.p); l.color.copy(r.e.c); l.distance = r.e.r; l.intensity = r.e.i * k * k * (3 - 2 * k) * night * (r.e.stop !== undefined ? boost[r.e.stop] : 1); });
    },
  };
}
