// The self-driving auto-rickshaw.
import * as THREE from 'three';
import { patch, U } from './air.js';
import { bake } from './roadside.js';
import { tint } from './build.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { at, yaw, bend } from './route.js';

const sign = (text, w, h, o = {}) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = o.bg ?? '#e6f75f'; x.fillRect(0, 0, w, h); x.fillStyle = o.fg ?? '#12180f';
  x.font = `${o.weight ?? 800} ${o.size ?? h * 0.62}px ${o.font ?? 'OldschoolGrotesk, "Arial Black", sans-serif'}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h * 0.53);
  if (o.border) { x.strokeStyle = o.fg ?? '#12180f'; x.lineWidth = o.border; x.strokeRect(o.border, o.border, w - o.border * 2, h - o.border * 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

const VPARS = /* glsl */`
attribute vec4 _mat; varying vec4 vMat; uniform float uRoll,uSteer;
float partOf(){ return floor(_mat.w*255./40.+.5); }
vec2 spin(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(p.x*c-p.y*s,p.x*s+p.y*c); }
`;

export function createVehicle(gltf, quality) {
  const get = (n) => gltf.scene.getObjectByName(n);
  const V = { uRoll: { value: 0 }, uSteer: { value: 0 }, uHead: { value: 0.4 }, uTail: { value: 1 }, uSign: { value: 1 } };
  const mat = patch(new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 1, clearcoat: quality.low ? 0 : 1, clearcoatRoughness: 0.09, side: THREE.DoubleSide, envMapIntensity: 1.7 }), {
    pre: '#define NO_SCAN\n', uniforms: V, vPars: VPARS,
    vNormal: 'vMat=_mat; { float p=partOf(); if(p>.5&&p<2.5) objectNormal.yz=spin(objectNormal.yz,-uRoll/(p<1.5?.2954:.321)); if(abs(p-1.)<.5||abs(p-3.)<.5) objectNormal.zx=spin(objectNormal.zx,uSteer); }',
    vertex: /* glsl */`{ float p=partOf();
      if(p>.5&&p<2.5){ vec2 c=p<1.5?vec2(.2954,-1.075):vec2(.321,1.071); transformed.yz=spin(transformed.yz-c,-uRoll/c.x)+c; }
      if(abs(p-1.)<.5||abs(p-3.)<.5){ vec2 c=vec2(-.95,0.); transformed.zx=spin(transformed.zx-c,uSteer)+c; }
      if(p>3.5){ float k=max(1.88-transformed.y,0.); transformed.x+=sin(uTime*7.+transformed.z*5.)*k*.10; transformed.z+=k*(.10+.05*sin(uTime*9.+transformed.z*7.))*min(uWind,2.); } }`,
    fPars: 'varying vec4 vMat; uniform float uHead,uTail,uSign,uWet;',
    rough: 'roughnessFactor=clamp(vMat.y,.05,1.); metalnessFactor=vMat.x;',
    lights: quality.low ? '' : 'material.clearcoat*=step(10.,mod(vMat.z*255.+.5,40.));',
    emit: '{ float k=floor((vMat.z*255.+.5)/40.); if(k>.5&&k<1.5) totalEmissiveRadiance+=vec3(1.,.9,.68)*uHead; else if(k>1.5&&k<2.5) totalEmissiveRadiance+=vec3(1.,.035,.02)*uTail; else if(k>2.5&&k<3.5) totalEmissiveRadiance+=vec3(1.,.36,.02)*uTail*.55; else if(k>3.5&&k<4.5) totalEmissiveRadiance+=vec3(1.,.82,.2)*uSign*.35; else if(k>4.5) totalEmissiveRadiance+=diffuseColor.rgb*(.22+.018*uHead); }',
  });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const body = new THREE.Mesh(bake(get(quality.low ? 'lo' : 'body')), mat); body.castShadow = true; body.receiveShadow = true; body.layers.set(1);
  const reflected = new THREE.Mesh(bake(get('lo')), mat); // only the mirror sees this one
  reflected.layers.set(2); reflected.receiveShadow = true; // the same as the body, so they share a shader
  const glass = new THREE.Mesh(bake(get('glass')), patch(new THREE.MeshPhysicalMaterial({ color: '#9fb4b4', transparent: true, opacity: 0.22, roughness: 0.04, metalness: 0, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }), { pre: '#define NO_SCAN\n' })); glass.layers.set(1);

  const rig = new THREE.Group(); // body roll and bounce
  const group = new THREE.Group(); group.add(rig); rig.add(body, reflected, glass);

  // Lettering: the roof lamp, and the plate under the windscreen.
  const lamp = sign('AGENT', 256, 88, { size: 64 });
  const mk = (tex, w, h, em = 0) => { const m = patch(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(em, em, em), roughness: 0.5 }), { pre: '#define NO_SCAN\n' }); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.layers.set(1); rig.add(p); return p; };
  const roofBack = mk(lamp, 0.34, 0.115, 1.2); roofBack.position.set(0, 1.868, -0.615);
  const roofFront = mk(lamp, 0.34, 0.115, 1.2); roofFront.position.set(0, 1.868, -0.712); roofFront.rotation.y = Math.PI;
  const plate = mk(sign('AK 07 AI 26', 320, 112, { bg: '#f2c500', size: 52, border: 5 }), 0.4, 0.14); plate.position.set(0, 1.235, -0.972); plate.rotation.set(0.28, Math.PI, 0);

  // Nimbu-mirchi: a lemon, seven green chillies and another lemon on a thread, hung at the back to keep bad luck away.
  // And a string of marigolds across the front of the roof.
  const charm = new THREE.Group(); charm.position.set(0.34, 1.74, 1.71); rig.add(charm);
  const deco = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), { pre: '#define NO_SCAN\n', fPars: 'uniform float uNight;', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.18;' });
  { const g = []; const lemon = (y) => { const e = new THREE.SphereGeometry(0.034, 10, 8); e.scale(1, 1.25, 1); e.translate(0, y, 0); return tint(e, '#e8d12a'); };
    g.push(tint(new THREE.CylinderGeometry(0.0025, 0.0025, 0.3, 4).translate(0, -0.15, 0), '#e8e2cf'), lemon(-0.05));
    for (let i = 0; i < 7; i++) { const c = new THREE.ConeGeometry(0.009, 0.085, 6); c.rotateZ(Math.PI); c.rotateY(i * 0.9); c.rotateX(0.18 * Math.sin(i * 2.1)); c.translate(Math.sin(i * 2.4) * 0.012, -0.1 - i * 0.022, Math.cos(i * 2.4) * 0.012); g.push(tint(c, i % 3 ? '#2f7a1e' : '#3e8f26')); }
    g.push(lemon(-0.29));
    const m = new THREE.Mesh(mergeGeometries(g), deco); m.layers.set(1); m.castShadow = true; charm.add(m); }
  { const g = []; for (let i = 0; i <= 26; i++) { const k = i / 26, b = new THREE.IcosahedronGeometry(0.026, 1); b.translate(-0.56 + k * 1.12, 1.79 - Math.sin(k * Math.PI) * 0.09, -0.98); g.push(tint(b, i % 4 === 1 ? '#f2c80f' : '#f07a10')); }
    const m = new THREE.Mesh(mergeGeometries(g), deco); m.layers.set(1); rig.add(m); }

  // Soft contact shadow, so it always sits on the road.
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; void main(){ vec2 q=abs(v)*vec2(1.,1.); float d=length(max(q-vec2(.42,.55),0.)); float a=smoothstep(.45,.0,d)*.82; gl_FragColor=vec4(0.,0.,0.,a); }' }));
  blob.position.y = 0.012; blob.layers.set(1); blob.renderOrder = 1; group.add(blob);

  // Headlamp: one real spot light, and a visible beam for wet air.
  const spot = new THREE.SpotLight('#ffe2b0', 0, 46, 0.5, 0.75, 1.6); // It lives in the scene, not in this group: three.js counts a light twice when it compiles a group that holds one.
  const lampAt = new THREE.Vector3(0, 0.95, -1.35), lampTo = new THREE.Vector3(0, -0.2, -14);
  const beamGeo = new THREE.CylinderGeometry(0.1, 2.5, 13, 24, 1, true); beamGeo.translate(0, -6.5, 0); beamGeo.rotateX(Math.PI / 2); beamGeo.rotateY(Math.PI);
  const uBeam = { value: 0 };
  const beam = new THREE.Mesh(beamGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uBeam }, vertexShader: 'varying vec3 vN,vP; varying float vZ; void main(){ vZ=-position.z; vec4 m=modelViewMatrix*vec4(position,1.); vP=m.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec3 vN,vP; varying float vZ; uniform float uBeam; void main(){ float e=abs(dot(normalize(vN),normalize(vP))); float z=clamp(vZ/13.,0.,1.); gl_FragColor=vec4(vec3(1.,.86,.62)*pow(clamp(e,0.,1.),1.6)*pow(clamp(1.-z,0.,1.),2.2)*uBeam,1.); }' }));
  beam.position.set(0, 0.98, -1.42); beam.rotation.x = -0.06; beam.layers.set(1); rig.add(beam);

  const pos = new THREE.Vector3(); let lastV = 0, swing = 0;
  return {
    group, rig, spot, V, pos, body, charm,
    /** Put it at s on the road, d metres right of the centre line. `speed` is in m/s, for lean and shake. */
    update(s, d, speed, night, dark, t, held = null, dt = 1 / 60) {
      at(s, d, 0, pos); group.position.copy(pos);
      const k = held ? held.steer * 0.08 + held.psi * 0.02 : bend(s + 1); group.rotation.y = yaw(s) - (held ? held.psi : 0);
      V.uRoll.value = held ? (V.uRoll.value + speed * dt) : s; V.uSteer.value = THREE.MathUtils.clamp(held ? held.steer * 0.45 : k * 5.5, -0.5, 0.5);
      const sp = Math.min(Math.abs(speed), 30);
      rig.rotation.z = THREE.MathUtils.clamp(k * sp * 0.09, -0.07, 0.07) + Math.sin(t * 31) * 0.0016 + Math.sin(s * 0.9) * 0.004 * Math.min(1, sp / 6);
      rig.rotation.x = Math.sin(s * 0.61) * 0.004 * Math.min(1, sp / 6); rig.position.y = Math.sin(t * 47) * 0.0014 + Math.abs(Math.sin(s * 1.15)) * 0.008 * Math.min(1, sp / 6);
      const lamp_ = Math.max(night, dark);
      V.uHead.value = 1.2 + lamp_ * 16; V.uTail.value = 2.2 + lamp_ * 7; V.uSign.value = 0.6 + lamp_ * 3;
      // The charm swings: back when it speeds up, forward when it brakes, side to side in the turns.
      const acc = dt > 0 ? (speed - lastV) / dt : 0; lastV = speed; swing = swing * Math.exp(-6 * dt) + THREE.MathUtils.clamp(acc, -6, 6) * 0.24 * dt;
      charm.rotation.x = swing + Math.sin(t * 3.1) * 0.05; charm.rotation.z = -k * sp * 0.4 + Math.sin(t * 2.3) * 0.06;
      rig.updateWorldMatrix(true, false); spot.position.copy(lampAt).applyMatrix4(rig.matrixWorld); spot.target.position.copy(lampTo).applyMatrix4(rig.matrixWorld); spot.target.updateMatrixWorld();
      spot.intensity = lamp_ * 150; uBeam.value = lamp_ * 0.05;
      for (const p of [roofBack, roofFront]) p.material.emissive.setScalar(0.5 + lamp_ * 2.4);
    },
  };
}
