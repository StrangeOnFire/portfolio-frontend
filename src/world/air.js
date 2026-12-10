// Uniforms every material shares, and the patch that gives three.js materials our air and machine vision.
import * as THREE from 'three';
import { NOISE, AIR_PARS } from './glsl.js';

export const U = {
  uTime: { value: 0 },
  uAir: { value: null },
  uFog: { value: new THREE.Vector4(0.0016, 0.02, 0.96, 0) }, // density, height falloff, maximum
  uSunDir: { value: new THREE.Vector3(0, 0.1, -1) },
  uSunGlow: { value: new THREE.Color(0, 0, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uNight: { value: 0 }, uLamp: { value: 0 }, uWet: { value: 0.5 }, uRain: { value: 0 }, uWind: { value: 1 },
  uScan: { value: new THREE.Vector4(0, 0, 14, 90) }, // amount, wave offset, wave spacing, range
  uScanPos: { value: new THREE.Vector4() }, uScanCol: { value: new THREE.Color('#d8f04a') },
  envMapB: { value: null }, envMapMix: { value: 0 },
  uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 },
  uGround: { value: new THREE.Color(0.1, 0.1, 0.12) },
};

// Two environment maps, cross-faded: the light keeps up with the time of day.
// r187 stores the prefiltered environment as a mip-mapped cube, read with textureLod.
const C = THREE.ShaderChunk;
if (!C.envmap_common_pars_fragment.includes('envMapB')) {
  C.envmap_common_pars_fragment = C.envmap_common_pars_fragment.replace('uniform samplerCube envMap;',
    'uniform samplerCube envMap; uniform samplerCube envMapB; uniform float envMapMix;\nvec4 envTex(vec3 d,float m){ return mix(textureLod(envMap,d,m),textureLod(envMapB,d,m),envMapMix); }');
  C.envmap_physical_pars_fragment = C.envmap_physical_pars_fragment.replaceAll('textureLod( envMap, ', 'envTex( ');
}

/**
 * Patch a Standard or Physical material. `g` holds optional GLSL snippets:
 *   pre (lines before everything: #defines), vPars, vertex (edits `transformed`), vNormal (edits `objectNormal`), fPars,
 *   color (edits `diffuseColor`), rough (edits roughnessFactor / metalnessFactor), normal (edits `normal`),
 *   emit (adds to `totalEmissiveRadiance`), out (edits `outgoingLight`), uniforms.
 */
export function patch(mat, g = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, g.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform float uTime; uniform float uWind;\n${NOISE}${g.vPars ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${g.vNormal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${g.vertex ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 w_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n w_=instanceMatrix*w_;\n#endif\n vW=(modelMatrix*w_).xyz; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${g.pre ?? ''}varying vec3 vW;\n${NOISE}${AIR_PARS}${g.fPars ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${g.color ?? ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${g.rough ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${g.normal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${g.emit ?? ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${g.lights ?? ''}`)
      .replace('#include <opaque_fragment>', `${g.out ?? ''}\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb=throughAir(machineVision(gl_FragColor.rgb,vW),vW);');
  };
  const key = Object.values(g).filter((v) => typeof v === 'string').join('|');
  mat.customProgramCacheKey = () => key;
  return mat;
}
