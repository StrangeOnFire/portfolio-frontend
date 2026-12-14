@AGENTS.md

# The 3D ride

Read [SPEC.md](SPEC.md) before changing how the site looks, and log choices in [DECISIONS.md](DECISIONS.md).

- **three.js 0.187.0, pinned.** `WebGLRenderer` and GLSL only: no `WebGPURenderer`, no TSL. Import from `three` and `three/addons/...`. Read the shader chunk you are about to patch in `node_modules/three/src` first: in this version the environment map is a mip-mapped cube and `vColor` is a vec4.
- **The scene is a pure function of `b`** (section + progress) and time. Camera, time of day, rain and exposure all live in the sheet in `src/world/rig.js`. Tune there first.
- **One loop**, in `src/components/ride/Ride.js`. Nothing per-frame goes through React state.
- **Every Standard or Physical material goes through `patch()`** in `src/world/air.js`. An unpatched one has no second environment map bound and will break the draw.
- **Layers:** 0 = seen and mirrored, 1 = seen only, 2 = mirrored only.
- **Nothing three.js in the first load.** Components may import `src/world/map.js`; everything else in `src/world/` is loaded with `import()` from `Ride.js`.
- **All copy is HTML** in `src/components/Journey.js`.
- **Look before you claim.** After a visual change: `npm run build && npx next start -p 4173`, then `node tools/capture.mjs http://localhost:4173 --steps 12 --load-wait 9000 --max-mb 15 --max-frame-ms 20 --max-errors 0`, and open the pictures. Never report motion or sound as good: only a person can judge them.
- If a view that appears in `public/world/stills/` changes, retake them with `node tools/stills.mjs http://localhost:4173`.
- **Analytics** (Umami, live site only): count things with `track()` from `src/components/track.js`, or mark a link or button with `data-track="Name"`. Never `data-umami-event`: it breaks same-tab links.
- New imported asset? Add it to [LICENSES.md](LICENSES.md) and `public/credits.txt`.
