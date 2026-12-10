// Planar reflection at road height, for wet asphalt and still water. After three.js `Reflector`
// (examples/jsm/objects/Reflector.js, r187), reduced to one horizontal plane and rendered at part resolution.
import * as THREE from 'three';
import { U } from './air.js';
import { ROAD_Y } from './route.js';

export function createMirror(scale) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 });
  const cam = new THREE.PerspectiveCamera(); cam.layers.set(0);
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), eye = new THREE.Vector3(), look = new THREE.Vector3(), rot = new THREE.Matrix4(), up = new THREE.Vector3();
  U.uMirror.value = rt.texture;
  return {
    rt, cam,
    size(w, h) { rt.setSize(Math.max(4, Math.round(w * scale)), Math.max(4, Math.round(h * scale))); },
    render(renderer, scene, main) {
      eye.setFromMatrixPosition(main.matrixWorld); rot.extractRotation(main.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(eye);
      up.set(0, 1, 0).applyMatrix4(rot); up.y = -up.y;
      eye.y = 2 * ROAD_Y - eye.y; look.y = 2 * ROAD_Y - look.y;
      cam.position.copy(eye); cam.up.copy(up); cam.lookAt(look);
      cam.near = main.near; cam.far = main.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(main.projectionMatrix);
      U.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // Clip away everything below the road (oblique near plane).
      plane.setComponents(0, 1, 0, -ROAD_Y + 0.02).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = cam.projectionMatrix, e = p.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;
      cam.projectionMatrixInverse.copy(p).invert();
      const t = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.state.buffers.depth.setMask(true); renderer.clear(); renderer.render(scene, cam);
      renderer.setRenderTarget(t); renderer.shadowMap.autoUpdate = sh;
    },
    dispose() { rt.dispose(); },
  };
}
