// Taking the wheel: the rickshaw under the visitor's control, kept on its side of the road, with a camera
// that follows it. Positions are in the road's own terms: s metres along it, d metres right of the centre line,
// and psi, the heading in radians to the right of the road's direction.
import * as THREE from 'three';
import { at, bend, frame, L, ROAD_Y, S, COW_S } from './route.js';
import { track } from './rig.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (x, t, k, dt) => x + (t - x) * (1 - Math.exp(-k * dt));
const wrap = (s) => ((s % L) + L) % L;

// Our carriageway: from the kerb to the median. The rickshaw keeps left, as everyone in India does.
const KERB = -8.35, MEDIAN = -1.55; // where the rickshaw's side meets the kerb face (-9.2) and the median (-0.72)
const TOP = 19, BACK = 4.5; // m/s: about 70 km/h forward (an auto is no sports car), a crawl in reverse

/** Where on the ride (b) a point of the road (s) is shown: the scripted ride, run backwards. */
export function bAt(s) {
  s = wrap(s);
  if (s >= S.chai) return 8.9;
  let a = 0, b = 8.85;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (track.s(m) < s) a = m; else b = m; }
  return (a + b) / 2;
}

export function createDrive() {
  const car = { s: 0, d: -6.5, psi: 0, v: 0, steer: 0, bump: 0 };
  const cam = { p: new THREE.Vector3(), l: new THREE.Vector3(), ready: false };
  const f = {}, q = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
  let hit = 0;

  return {
    car,
    /** Start from wherever the ride had got to. */
    begin(s, d, camera) { Object.assign(car, { s: wrap(s), d: clamp(d, KERB, MEDIAN), psi: 0, v: 0, steer: 0, bump: 0 }); cam.p.copy(camera.position); camera.getWorldDirection(q); cam.l.copy(camera.position).addScaledVector(q, 10); cam.ready = true; },
    /**
     * One step. `input`: { throttle: -1..1, steer: -1..1, brake: bool }. `others`: cars on our side, as [{ s, d }].
     * Returns how hard it hit something this step (0 if nothing), for a sound and a shake.
     */
    step(dt, input, others = []) {
      hit = 0;
      car.steer = damp(car.steer, clamp(input.steer, -1, 1), 7, dt);
      const v = car.v, th = input.throttle;
      // Engine, brakes and drag. Pressing back while rolling forward brakes; once stopped, it reverses.
      // The pedal is proportional: a little scroll, a little throttle.
      let a = 0; const p = Math.min(1, Math.abs(th));
      if (input.brake) a = -Math.sign(v) * 14;
      else if (th > 0.02) a = v < 0 ? 12 * p : p * (4.2 * (1 - (v / TOP) ** 2) + 0.6);
      else if (th < -0.02) a = v > 0.3 ? -11 * p : -p * 3 * (1 - (-v / BACK) ** 2);
      a -= v * 0.06 + Math.sign(v) * (p < 0.05 ? 0.9 : 0.15);
      car.v = v + a * dt; if (Math.sign(car.v) !== Math.sign(v) && v !== 0 && !(th < 0 && v <= 0.3) && !(th > 0 && v < 0)) car.v = 0;
      car.v = clamp(car.v, -BACK, TOP);
      // Steering: tighter at walking pace, gentler at speed. The road bending away turns the heading against us.
      const turn = (car.v / (5.5 + Math.abs(car.v) * 0.42)) * car.steer * 0.55;
      car.psi += (turn - bend(car.s) * car.v * Math.cos(car.psi)) * dt;
      // Hands off the wheel, the agent drives: it follows the bends and settles into the middle of its lane.
      if (Math.abs(input.steer) < 0.05) {
        const lane = car.d < -4.85 ? -6.6 : -2.95, want = clamp((lane - car.d) * 0.09, -0.22, 0.22) * Math.sign(car.v || 1);
        car.psi += (want - car.psi) * (1 - Math.exp(-2.6 * dt * Math.min(1, Math.abs(car.v) / 3)));
      }
      car.psi = clamp(car.psi, -1.25, 1.25);
      // Move.
      car.s = wrap(car.s + car.v * Math.cos(car.psi) * dt);
      car.d += car.v * Math.sin(car.psi) * dt;
      // The kerb and the median are walls: glance off them. Grazing costs little; hitting square on costs a lot.
      if (car.d < KERB || car.d > MEDIAN) {
        const into = Math.abs(Math.sin(car.psi)); hit = Math.abs(car.v) * into;
        car.d = clamp(car.d, KERB, MEDIAN); car.psi *= -0.3; car.v *= 1 - 0.7 * Math.min(1, into * 2.5);
      }
      // The cow does not move. Nor do the cars it would hit.
      // Only what the rickshaw runs into stops it (a car ahead and slower, or one behind as it reverses):
      // a car that comes up from behind just goes by.
      const block = (s, d, rs, rd, ov = 0) => { const ds = wrap(car.s - s + L / 2) - L / 2, dd = car.d - d; if (Math.abs(ds) >= rs || Math.abs(dd) >= rd) return; const closing = ds < 0 ? car.v > ov : car.v < 0 && car.v < ov; if (!closing) return; hit = Math.max(hit, Math.abs(car.v - ov)); car.s = wrap(s + Math.sign(ds || -1) * rs); car.v = ov - (car.v - ov) * 0.25; };
      block(COW_S, -5.6, 2.4, 1.6);
      for (const o of others) block(o.s, o.d, 3.4, 1.45, o.v ?? 0);
      car.bump = Math.max(car.bump * Math.exp(-6 * dt), Math.min(1, hit / 8));
      return hit;
    },
    /** Chase camera, a little behind and above, swinging round with the rickshaw. Returns its focus distance. */
    aim(camera, aspect, dt, t) {
      frame(car.s, f);
      const h = Math.atan2(f.tx, f.tz) - car.psi; // world heading
      fwd.set(Math.sin(h), 0, Math.cos(h)); right.set(-fwd.z, 0, fwd.x);
      at(car.s, car.d, 0, q);
      const tall = clamp((1.5 - aspect) / 0.95, 0, 1), back = 6.6 + tall * 2.2 + Math.max(0, car.v) * 0.05, up = 2.35 + tall * 0.6;
      const p = q.clone().addScaledVector(fwd, -back); p.y = ROAD_Y + up;
      const l = q.clone().addScaledVector(fwd, 4.5); l.y = ROAD_Y + 1.05;
      if (!cam.ready) { cam.p.copy(p); cam.l.copy(l); cam.ready = true; }
      cam.p.lerp(p, 1 - Math.exp(-5 * dt)); cam.l.lerp(l, 1 - Math.exp(-8 * dt));
      // A thump shakes it.
      const sh = car.bump * 0.12;
      camera.position.copy(cam.p).add(new THREE.Vector3(Math.sin(t * 61) * sh, Math.sin(t * 47) * sh, 0));
      camera.lookAt(cam.l);
      const fov = 50 * (1 + 0.32 * tall) + Math.max(0, car.v) * 0.45;
      if (Math.abs(fov - camera.fov) > 0.01 || camera.aspect !== aspect) { camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
      return camera.position.distanceTo(q.setY(ROAD_Y + 1.1));
    },
    end() { cam.ready = false; },
    /** Heading of the rickshaw's body relative to the road, and how far its front wheel is turned. */
    get psi() { return car.psi; },
  };
}
