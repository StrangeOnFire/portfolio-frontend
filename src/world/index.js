// The world: one renderer, one loop, one progress value.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { U } from './air.js';
import { createSky } from './sky.js';
import { createOcean } from './ocean.js';
import { createMirror } from './mirror.js';
import { createPost } from './post.js';
import { createGround, G, LAMP_GAP } from './ground.js';
import { createPalms, createLamps } from './roadside.js';
import { createVehicle } from './vehicle.js';
import { createScenery } from './scenery.js';
import { createTunnel } from './tunnel.js';
import { createBazaar } from './bazaar.js';
import { createStops } from './stops.js';
import { createChai } from './chai.js';
import { createTitle } from './title.js';
import { createRain, createTraffic, createFireworks, createLights } from './effects.js';
import { aim, track, SECTIONS } from './rig.js';
import { createDrive, bAt } from './drive.js';
import { createCrowd } from './crowd.js';
import { createProps } from './props.js';
import { L, ROAD_Y, S, at } from './route.js';

const damp = (x, t, k, dt) => x + (t - x) * (1 - Math.exp(-k * dt));
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * @param canvas, quality (a tier), base (where the world's files live), skills (18 names), images (3 project pictures),
 *        fonts ({ display, body, neon, hindi }), onProgress(0..1), wanted() (false: stop loading), still (no camera drift, for captures)
 */
export async function createWorld({ canvas, quality, base = '/world/', name = 'AYUSH KUMAR', skills, images, fonts, onProgress = () => {}, wanted = () => true, still = false, debug = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = quality.shadow > 0; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  renderer.debug.checkShaderErrors = debug; // asking each shader how it went makes the page wait for it
  let dpr = Math.min(window.devicePixelRatio || 1, quality.dpr);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.45, 4400); camera.layers.enable(1);

  // ---- load
  let done = 0, total = 0;
  const step = (p) => { total++; return p.then((r) => { done++; onProgress((0.7 * done) / total); return r; }); };
  // Pictures are unpacked away from the main thread, where the browser can (the same test GLTFLoader makes).
  const ua = navigator.userAgent, old = typeof createImageBitmap === 'undefined' || (/^((?!chrome|android).)*safari/i.test(ua) && +(ua.match(/Version\/(\d+)/)?.[1] ?? 0) < 17) || +(ua.match(/Firefox\/(\d+)/)?.[1] ?? 999) < 98;
  const bitmaps = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const tl = old ? new THREE.TextureLoader() : { loadAsync: (url) => bitmaps.loadAsync(url).then((b) => { const t = new THREE.Texture(b); t.flipY = false; t.needsUpdate = true; return t; }) };
  const gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const tex = {}, models = {}, pics = [], files = { sunset: quality.low ? 'sky/sunset-sm' : 'sky/sunset', dusk: 'sky/dusk', night: 'sky/night' };
  for (const n of ['asphalt', 'pavers', 'concrete', 'rockface']) for (const m of ['c', 'n', 'arm']) files[`${n}_${m}`] = `tex/${n}_${m}`;
  for (const m of ['c', 'n']) files[`plaster_${m}`] = `tex/plaster_${m}`;
  const jobs = Object.entries(files).map(([k, f]) => step(tl.loadAsync(`${base}${f}.webp`)).then((t) => { tex[k] = t; }));
  for (const n of ['tuktuk', 'palm', 'cliff', 'car', 'chair', 'zebu', 'boat', 'scooter', 'thela', 'shrine']) jobs.push(step(gl.loadAsync(`${base}models/${n}.glb`)).then((g) => { models[n] = g; }));
  images.forEach((src, i) => jobs.push(step(tl.loadAsync(src)).then((t) => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = quality.aniso; pics[i] = t; })));
  await Promise.all(jobs);
  if (!wanted()) { renderer.dispose(); return null; }
  for (const m of ['c', 'n']) { const t = tex[`plaster_${m}`]; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = quality.aniso; if (m === 'c') t.colorSpace = THREE.SRGBColorSpace; }

  // ---- build
  const sky = createSky(renderer, tex); scene.add(sky.dome, sky.sun);
  if (quality.low) sky.sun.shadow.camera.far = 60;
  if (quality.shadow) sky.sun.shadow.mapSize.set(quality.shadow, quality.shadow);
  const ocean = createOcean(sky, quality);
  const ground = createGround(tex, quality);
  const palms = createPalms(models.palm, quality), lamps = createLamps();
  const car = createVehicle(models.tuktuk, quality); scene.add(car.spot, car.spot.target);
  const scenery = createScenery(models, quality);
  const tunnel = createTunnel(tex, models, fonts, quality);
  const bazaar = createBazaar(tex, skills, fonts, quality);
  const stops = createStops(pics, quality, fonts);
  const chai = createChai(tex, models, fonts);
  const title = createTitle(name, fonts); scene.add(title.group);
  const props = createProps(models, quality);
  const crowd = createCrowd(quality); crowd.group.visible = false; scene.add(crowd.group); let crowdOn = false;
  const rain = createRain(quality.rain), traffic = createTraffic(models, car.body.material, quality), fireworks = createFireworks(quality);
  scene.add(ocean.mesh, ground.group, palms.group, lamps.group, car.group, scenery.group, tunnel.group, bazaar.group, stops.group, chai.group, props.group, rain, traffic.group, fireworks.group);
  // Lamps that actually light things: street lamps, tunnel lamps, neon, billboards, the stall.
  const emitters = [...bazaar.lights, ...stops.lights, ...chai.lights];
  for (let s = LAMP_GAP / 2; s < L; s += LAMP_GAP) if (s < S.tunnelIn - 6 || s > S.tunnelOut + 6) emitters.push({ s, p: at(s, -2.6, 8.4, new THREE.Vector3()), c: new THREE.Color('#ffb066'), i: 95, r: 24 });
  for (let s = S.tunnelIn + 6; s < S.tunnelOut; s += 12) emitters.push({ s, p: at(s, -2, 6.4, new THREE.Vector3()), c: new THREE.Color('#ff9a48'), i: 60, r: 17, stop: 3 });
  const lights = createLights(scene, emitters, quality.lights_);
  const fill = new THREE.DirectionalLight('#ffd9c8', 0.4); scene.add(fill, fill.target);

  const mirror = quality.mirror ? createMirror(quality.mirror) : null; if (mirror) { mirror.cam.layers.enable(2); U.uMirrorOn.value = 1; }
  const post = createPost(renderer, quality); title.mat.uniforms.uRes = post.uniforms.uRes;

  let W = 1, H = 1, aspect = 1;
  function resize(w = window.innerWidth, h = window.innerHeight) {
    W = w; H = h; aspect = w / h; frameNo = 0; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    const pw = Math.floor(w * dpr), ph = Math.floor(h * dpr); post.size(pw, ph); mirror?.size(pw, ph);
    const px = Math.max(1, (ph / 900) * 1.1); scenery.setPx(px); traffic.setPx(ph / 900); state.px = px; title.layout(aspect, h);
  }

  // What is not needed for the opening shot, where on the ride (b) it matters, and whether it may be shown yet.
  const parts = { traffic: { group: traffic.group, at: 0.4 }, tunnel: { group: tunnel.group, at: 2.6 }, bazaar: { group: bazaar.group, at: 4 }, rain: { group: rain, at: 4.1 }, stops: { group: stops.group, at: 5 }, props: { group: props.group, at: 4.2 }, chai: { group: chai.group, at: 8 }, fireworks: { group: fireworks.group, at: 9.3 } };
  for (const k in parts) { parts[k].ready = false; parts[k].group.visible = false; }
  let gone = false;

  // ---- frame
  const state = { lens: 1, px: 1, flash: 0, rainWish: null, fireWish: 0, glowBoost: 0, honk: 0 };
  let frameNo = 0, mirrorEvery = quality.mirrorEvery, lastS = null, speed = 0; const sunV = new THREE.Vector3(), pointer = { x: 0, y: 0 }, fwd = new THREE.Vector3(), boost = [0, 0, 0, 1];
  // Exposure the night wants at each hour, from the sheet: driving keeps one hour, wherever the road goes.
  const EXP = [[0, 0.56], [0.07, 0.62], [0.12, 0.68], [0.18, 0.74], [0.22, 0.86], [0.27, 1.1], [0.37, 1.35], [0.6, 1.15], [0.86, 1.2], [1, 1.2]];
  const expFor = (x) => { for (let i = 1; i < EXP.length; i++) if (x <= EXP[i][0]) { const [a, p] = EXP[i - 1], [c, q] = EXP[i]; return p + ((q - p) * (x - a)) / (c - a); } return 1.2; };
  const drive = createDrive(); let driving = null; // { tod } while the visitor has the wheel

  function draw(b, t, dt) {
    b = Math.min(SECTIONS, Math.max(0, b)); U.uTime.value = t;
    let K = (c) => track[c](b), s, d, focus, far;
    if (driving) {
      // The set pieces follow the road: the stretch of road the rickshaw is on is shown as the ride shows it,
      // but at the hour the visitor took the wheel.
      b = bAt(drive.car.s); const Kb = K, tod = driving.tod;
      const over = { tod, exp: (Kb('exp') * expFor(tod)) / expFor(Kb('tod')), ap: 1.4, L: 0, R: 0, T: 0, B: 0 };
      K = (c) => (c in over ? over[c] : Kb(c));
      s = drive.car.s; d = drive.car.d; focus = drive.aim(camera, aspect, dt, t); far = focus + 8;
      speed = drive.car.v; lastS = null;
    } else {
      ({ s, d, focus, far } = aim(camera, b, aspect, still ? 0 : t, pointer));
      if (lastS === null || dt === 0) lastS = s;
      const v = dt > 0 ? (s - lastS) / dt : 0; lastS = s; speed = dt > 0 ? damp(speed, v, 5, dt) : 0;
    }
    const tod = K('tod');
    const high = ss(30, 120, camera.position.y);
    sky.update(tod, scene); if (high > 0) U.uFog.value.x *= 1 - 0.55 * high;
    // Shadows matter while the sun is up. After dark they would cost a lot and show nothing.
    const sunlit = quality.shadow > 0 && tod < 0.46 && high === 0 && !(driving && b > 2.9); // the ride has no sun in the tunnel, market or city
    renderer.shadowMap.autoUpdate = sunlit; sky.sun.shadow.intensity = sunlit ? 1 - ss(0.34, 0.45, tod) : 0;
    const night = U.uNight.value, scan = K('scan');
    U.uRain.value = state.rainWish ?? K('rain'); U.uWet.value = K('wet'); U.uScan.value.x = scan;
    U.uScanPos.value.set(car.pos.x, ROAD_Y + 1.9, car.pos.z, 0); U.uScan.value.y = (t * 9) % U.uScan.value.z;
    U.uWind.value = 1 + 0.5 * U.uRain.value;
    G.uLampTo.value = tod < 0.14 ? -60 : s + 10 + 1700 * ss(0.14, 0.34, tod);
    G.uCull.value.set(s - K('r') * Math.cos((K('th') * Math.PI) / 180), driving ? 0 : 5 * (ss(1.1, 1.2, b) * (1 - ss(2.28, 2.42, b)) + ss(7.88, 7.95, b) * (1 - ss(8.3, 8.36, b))));
    car.update(s, d, speed, night, scan, t, driving ? drive.car : null, dt);
    const near = quality.low ? (high > 0 ? 260 : 190) : high > 0 ? 1600 : Math.abs(camera.position.y - ROAD_Y) < 7 ? 300 : 640;
    palms.window(s - (quality.low ? 30 : 80), s + near); lamps.window(s - 80, s + near + (high > 0 ? 1400 : 160));
    ocean.update(camera); title.update(driving ? SECTIONS : b);

    // Set pieces, and what is worth drawing at all from here
    const dead = ss(3.17, 3.22, b) * (1 - ss(3.86, 3.92, b)); const flick = b > 3.12 && b < 3.2 && Math.sin(t * 37) * Math.sin(t * 23) > 0.2 ? 0.8 : 0;
    tunnel.uDead.value = Math.min(1, dead + flick); tunnel.uPathOn.value = ss(3.42, 3.5, b) * (1 - ss(3.84, 3.9, b)); tunnel.uPath.value = ss(3.52, 3.68, b) * 1.04; tunnel.from(s);
    tunnel.group.visible = parts.tunnel.ready && ((b > 1.9 && b < 4.35) || high > 0); bazaar.group.visible = parts.bazaar.ready && b > 3.55; stops.group.visible = parts.stops.ready && b > 4.3 && !(quality.low && b > 8.2 && high === 0); chai.group.visible = parts.chai.ready && b > 7.4;
    stops.screens.forEach((u, i) => { const on = driving ? 1 : ss(5.02 + i, 5.22 + i, b); u.value = high > 0 ? 1 : on; boost[i] = on * (high > 0 ? 0 : 1); }); boost[3] = 1 - tunnel.uDead.value;
    const ud = stops.group.userData; ud.holo.value = driving ? 1 : ss(5.2, 5.75, b); ud.holoDim.value = driving ? 1 : (1 - 0.6 * ss(6.2, 7, b)) * (1 - 0.9 * high); ud.gate.value = driving ? 1.1 : ss(6.1, 6.75, b) * 1.1; ud.pop.value = driving ? 1 : ss(7.1, 7.3, b) * (1 - ss(8.1, 8.3, b));
    ocean.uniforms.uGlow.value = Math.max(ss(8.6, 9.6, b), driving ? 0.55 * night : 0) + state.glowBoost; const beat = (t * 1.15) % 1; ocean.uniforms.uBeat.value = Math.exp(-beat * 5) + 0.7 * Math.exp(-Math.abs(beat - 0.22) * 14);
    scenery.gRing.value = 2.2 * high; scenery.gCarpet.value = 0.9 + 1.6 * high; scenery.uWave.value = ss(9.12, 9.7, b);
    scenery.kites.set(1 - ss(0.2, 0.34, tod));
    fireworks.set(parts.fireworks.ready ? Math.max(ss(9.3, 9.6, b), state.fireWish, driving && tod > 0.85 ? 1 : 0) : 0, state.px); rain.visible = parts.rain.ready && U.uRain.value > 0.01 && !(s > S.tunnelIn - 4 && s < S.tunnelOut - 4) && high === 0;
    traffic.group.visible = parts.traffic.ready && scan < 0.5; if (traffic.group.visible) traffic.update(t, night);
    props.group.visible = parts.props.ready && high === 0; if (props.group.visible) props.window(s - 40, s + (quality.low ? 140 : 240));
    crowd.group.visible = crowdOn && high === 0 && scan < 0.5; if (crowd.group.visible) { const up = camera.position.y - ROAD_Y > 4; crowd.update(t, s, up ? 20 : quality.low ? 30 : 60, up ? (quality.low ? 50 : 100) : quality.low ? 70 : 220); } // from a drone they are specks: fewer, nearer

    camera.getWorldDirection(fwd); lights.update(car.pos.x + fwd.x * 8, ROAD_Y + 3, car.pos.z + fwd.z * 8, Math.max(night, 0) * (1 - high), boost);
    fill.position.copy(camera.position).addScaledVector(fwd, -6); fill.position.y += 3; fill.target.position.copy(car.pos); fill.target.updateMatrixWorld(); fill.intensity = (0.45 - 0.1 * night) * (1 - scan) * (1 - high); fill.color.set(night > 0.5 ? '#e8c9b0' : '#ffd9c8');

    // Where the sun is on screen, for the flare
    sunV.copy(sky.uniforms.uDiscDir.value).multiplyScalar(1000).add(camera.position).project(camera);
    const inView = sunV.z < 1 && Math.abs(sunV.x) < 1.15 && Math.abs(sunV.y) < 1.15, P = post.uniforms;
    P.uSunUv.value.set(sunV.x * 0.5 + 0.5, sunV.y * 0.5 + 0.5, inView ? (1 - ss(0.2, 0.4, tod)) * ss(1.15, 0.8, Math.max(Math.abs(sunV.x), Math.abs(sunV.y))) : 0);
    P.uFocus.value.set(focus * 0.72, Math.max(0, K('ap')) * state.lens, far); // the whole rickshaw is held sharp, nose to tail
    P.uExposure.value = K('exp'); P.uSpeed.value = Math.min(1, Math.abs(speed) / 70) * (1 - high); P.uLens.value = rain.visible ? Math.min(1, U.uRain.value) * 0.8 : 0;
    // On a tall screen the words are at the bottom, so that is where the shade goes.
    const tall = Math.min(1, Math.max(0, (1.5 - aspect) / 0.95));
    P.uShade.value.set(K('L') * (1 - 0.8 * tall), K('R') * (1 - 0.8 * tall), K('T'), Math.max(K('B'), tall * 0.95 * Math.max(K('R'), 0.7 * K('L'))));
    state.flash = Math.max(0, state.flash - dt * 3); sky.uniforms.uFlash.value = state.flash * (0.5 + 0.5 * Math.sin(t * 60));

    renderer.info.reset();
    sky.renderAir(renderer);
    if (mirror && frameNo++ % mirrorEvery === 0 && high < 0.5) mirror.render(renderer, scene, camera);
    U.uMirrorOn.value = mirror && high < 0.5 ? 1 : 0;
    renderer.setRenderTarget(post.target); renderer.clear(); renderer.render(scene, camera);
    post.render(camera);
    return { s, d, speed, tod, b };
  }
  resize();
  // ---- get ready: the opening scene now, the rest of the road afterwards
  // Three things must be true before anything is compiled, or the wrong versions get built and the right
  // ones are built later, one at a time, with the page frozen: the environment light is set, all the
  // lights are in the scene, and the target is the one they will draw to.
  const compile = (o) => { renderer.setRenderTarget(post.target); const job = renderer.compileAsync(o, camera, scene); renderer.setRenderTarget(null); return job; };
  sky.update(0, scene); sky.renderAir(renderer);
  const opening = [sky.dome, ocean.mesh, ground.group, palms.group, lamps.group, car.group, scenery.group, title.group];
  let ready = 0; const jobs_ = [...opening.map(compile), post.compile()];
  await Promise.all(jobs_.map((j) => j.then(() => onProgress(0.7 + (0.25 * ++ready) / jobs_.length))));
  draw(0, 0, 0); onProgress(1);
  // People arrive after the opening shot is up: fetched, posed and prepared in the background.
  const PEOPLE = ['male_adult_15', 'female_adult_06', 'wood_male_01', 'business_female_01', 'male_adult_17'].slice(0, quality.name === 'low' ? 3 : 5);
  crowd.load(gl, PEOPLE.map((n) => `${base}models/people/${n}.glb`), quality.shadow > 0 && !quality.low, quality.name === 'low' ? null : `${base}models/people/dog.glb`).then(() => compile(crowd.group)).then(() => { if (!gone) crowdOn = true; }).catch((e) => console.warn('No people today:', e));

  // Drawing something for the first time makes the graphics card stop and prepare it. Off screen, on a
  // postage stamp, one object a frame, nobody notices.
  const stamp = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: quality.samples }), SPARE = 5, eye = camera.clone(); eye.layers.set(SPARE);
  scene.traverse((o) => { if (o.isLight) o.layers.enable(SPARE); });
  function prepare(o) {
    const mask = o.layers.mask, cull = o.frustumCulled, shut = []; o.layers.set(SPARE); o.frustumCulled = false;
    for (let q = o; q; q = q.parent) if (!q.visible) { q.visible = true; shut.push(q); }
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(stamp); renderer.render(scene, eye); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = auto; o.layers.mask = mask; o.frustumCulled = cull; shut.forEach((q) => { q.visible = false; });
  }
  /** Prepare the rest of the road, nearest first. Resolves when there is nothing left to wait for. */
  async function finish(from = 0) {
    const order = Object.entries(parts).sort((x, y) => Math.abs(x[1].at - from) - Math.abs(y[1].at - from));
    for (const [, part] of order) {
      await compile(part.group);
      const list = []; part.group.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) list.push(o); });
      for (const o of list) { if (gone) return; prepare(o); await new Promise((r) => requestAnimationFrame(r)); }
      part.ready = true;
    }
    stamp.dispose();
  }

  return {
    renderer, scene, camera, draw, finish, resize, pointer, quality, post, state, car,
    /** Still slow at the lowest resolution? Give up the dearest effects, one step at a time. */
    lighten() { if (post.uniforms.uAO.value) post.uniforms.uAO.value = 0; else if (mirrorEvery < 3) mirrorEvery = 3; else ocean.uniforms.uOct.value = Math.min(ocean.uniforms.uOct.value, 10); },
    setDpr(v) { dpr = v; resize(W, H); }, get dpr() { return dpr; },
    info() { const { render, memory } = renderer.info; return { calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures, dpr, tier: quality.name, backend: 'webgl2' }; },
    /** Screen position (0..1) of a world point, for labels. */
    project(v, out) { out.copy(v).project(camera); out.x = out.x * 0.5 + 0.5; out.y = 0.5 - out.y * 0.5; return out; },
    cow: tunnel.cow, stalls: bazaar.stalls, title, traffic, drive, greet: bazaar.greet, crowd, get crowdReady() { return crowdOn; },
    /** Hand the wheel to the visitor, at the hour it is on the ride now (b), from wherever the rickshaw is. */
    takeWheel(b) { const K = (c) => track[c](Math.min(SECTIONS, b)); const ride = aim(camera, Math.min(8.85, b), aspect, 0, null); drive.begin(ride.s, ride.d, camera); driving = { tod: K('tod') }; },
    giveBack() { driving = null; drive.end(); lastS = null; },
    get driving() { return !!driving; },
    dispose() { gone = true; sky.dispose(); mirror?.dispose(); post.dispose(); scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material ?? [])) m.dispose?.(); }); renderer.dispose(); },
  };
}
