// The name, standing in the world: palms pass in front of it and the wet road mirrors it.
// It is laid out in the opening shot's own frame, so it fits any screen, then left where it is.
import * as THREE from 'three';
import { canvas } from './build.js';
import { aim } from './rig.js';

export function createTitle(text, fonts) {
  const [a, b] = text.split(' '), group = new THREE.Group(), cam = new THREE.PerspectiveCamera(42, 1, 0.45, 4400), ray = new THREE.Vector3();
  const make = (lines) => {
    const size = 340, lead = size * 0.86, probe = document.createElement('canvas').getContext('2d'); probe.font = `800 ${size}px ${fonts.display}`; probe.letterSpacing = '-8px'; probe.wordSpacing = '90px';
    const w = Math.ceil(Math.max(...lines.map((l) => probe.measureText(l).width)) + 60), h = Math.ceil(lead * lines.length + 50);
    const t = canvas(w, h, (x) => { x.font = `800 ${size}px ${fonts.display}`; x.letterSpacing = '-8px'; x.wordSpacing = '90px'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; lines.forEach((l, i) => x.fillText(l, 24, lead * (i + 1) - size * 0.06)); });
    t.colorSpace = THREE.NoColorSpace;
    return { t, ratio: w / h };
  };
  const wide = make([text]), tall = make([a, b]);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { map: { value: null }, uFade: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) } }, side: THREE.FrontSide,
    vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    // It dissolves as it reaches the menu, so the two are never read on top of each other.
    fragmentShader: 'uniform sampler2D map; uniform float uFade; uniform vec2 uRes; varying vec2 v; void main(){ float a=texture2D(map,v).a*uFade*(1.-smoothstep(.905,.965,gl_FragCoord.y/uRes.y)); if(a<.01) discard; gl_FragColor=vec4(mix(vec3(.050,.052,.026),vec3(.012,.040,.026),smoothstep(0.,.8,v.y)),a); }',
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.frustumCulled = false; mesh.renderOrder = -4; group.add(mesh);
  return {
    group, mat,
    /** Fit the opening frame: share of the width to fill, and where its top-left corner sits (0..1 of the frame). */
    layout(aspect, height) {
      const two = aspect < 1.05, pic = two ? tall : wide; mat.uniforms.map.value = pic.t; cam.aspect = 0;
      aim(cam, 0, aspect, 0, null);
      const D = 62, hh = Math.tan((cam.fov * Math.PI) / 360) * D, hw = hh * aspect, w = 2 * hw * (two ? 0.84 : 0.8), h = w / pic.ratio;
      const left = -hw * (two ? 0.88 : 0.9), top = hh * Math.min(two ? 0.7 : 0.8, 1 - 144 / height); // clear of the menu
      ray.set(left + w / 2, top - h / 2, -D).applyMatrix4(cam.matrixWorld);
      mesh.position.copy(ray); mesh.quaternion.copy(cam.quaternion); mesh.scale.set(w, h, 1);
    },
    update(b) { mat.uniforms.uFade.value = 1 - Math.min(1, Math.max(0, (b - 0.62) / 0.3)); mesh.visible = b < 0.95; },
  };
}
