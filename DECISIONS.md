# Decisions

Newest last. Rejections are here so nobody reopens them by accident.

- **2026-12-11** Ayush asked for a full revamp following the immersive-3d-web kit, and to be surprised: "something unique, out of the box... don't make it abstract or illustrative, make it like a proper modern game visual" (GTA 6, Far Cry 6, Sea of Thieves as inspiration, not a game).
- **2026-12-11** Rejected: a screen-printed train journey (illustrated), a dive through the eye logo (abstract), a tabletop machine (familiar).
- **2026-12-11** Concept: driverless auto-rickshaw, heart-shaped bay. Chosen because it needs no explaining to anyone who has been to India, and the rickshaw's real colours are already the brand's.
- **2026-12-11** Photographs for skies and scans for rock, code for everything else. Code-only skies looked like a video game, in the bad sense.
- **2026-12-11** Shop fronts are traced as little rooms in the shader. Flat painted shelves looked like a cartoon.
- **2026-12-11** The name is a dark silhouette. White was unreadable against the sunset.
- **2026-12-11** The cow is what lidar is for. In the drawn frames it must never be covered by the panel.
- **2026-12-11** No shadows after sunset: three times the triangles, nothing to see.
- **2026-12-11** The horn button is not a gate. Sound is offered, scrolling never waits for it.
- **2026-12-11** The clock shows the time in India. It used to show the visitor's own time and call it India.
- **2026-12-11** Removed the old site's sections and Swiper, Framer Motion, Flubber, axios and react-icons with them.

## Review fixes (11 December 2026)

- **A lost graphics context restarts the ride** in the same place, one tier lower. Twice within a minute, and it falls back to stills at the same section. Each ride makes its own canvas, because a lost one cannot be drawn on again.
- **Links within the page cut to black when the target is more than 1.2 sections away**, instead of scrolling past everything on the way. Focus moves to the section, so the keyboard carries on from there.
- **Lamp-posts and palms dissolve before they reach the lens** (`DISSOLVE` in `glsl.js`).
- **The resolution is changed before a frame is drawn, never after**: resizing a canvas wipes it.
- **Phone layout is chosen by shape** (`max-aspect-ratio: 21/20`), to match the 3D title. Phones on their side have their own block in `site.css`.

## Analytics (15 December 2026)

- **Umami Cloud**, free plan, no cookies. Vercel's free plan has no custom events, and on a one-page site page views alone say nothing.
- **Only on the live site**: the script is rendered when `VERCEL_ENV` is `production`, so previews and local builds count nothing.
- **What is counted**: how far down people get (`Reached 1 Statement` … `Reached 9 Finale`, once each), whether they got the 3D ride (quality, how long it took to start) or the stills (and why), graphics resets, clicks marked with `data-track`, cheat codes, sound on, and whether the contact form sent. Uncaught errors go to Umami's error list.
- **Not `data-umami-event`**: on a same-tab link Umami stops the click and navigates by itself, which breaks the ride's own links. `src/components/track.js` counts `data-track` clicks instead.
- **`data-exclude-hash`**: the menu changes only the `#`, which must not count as a new page.

## Search engines and AI assistants (15 December 2026)

- **One address**: `https://injeeniyar.com` (`src/data/site.mjs`). Production builds send every `*.vercel.app` host there with a 308 (`next.config.mjs`); the canonical link is set on the home page only, so the 404 page does not claim it.
- **robots.txt admits everyone, AI crawlers included**, except `/api/`. Being found and quoted is the point of a portfolio.
- **Structured data** (`src/data/seo.js`): a ProfilePage whose main entity is a Person, with `sameAs` GitHub and LinkedIn, plus the three projects. Projects use `contributor`, not `creator`, until the owner says what his role was.
- **`/llms.txt`** is kept because it costs nothing, but no major engine is confirmed to read it; Google says AI features need no special files. It is not counted as an AI-visibility measure.
- **No FAQ markup**: Google limits FAQ rich results to government and health sites.
- **Dates are set by hand** (`site.updated`), so the sitemap and structured data change when the words do, not on every deploy.
- **`data-nosnippet` on the HUD**: the meter and menu text come before the h1 in the HTML.

## The next level (22 December 2026)

- **Free assets only.** People are Microsoft Rocketbox avatars (MIT; they include South Asian clothing). Dogs, scooters, carts and shrines are CC BY models from Sketchfab, fetched through the Objaverse mirror. Everything is credited on the credits page and in LICENSES.md.
- **Crowds without a crowd's cost:** each avatar's walk and idle are played once at load and written into a half-float texture; hundreds of people then cost one draw per body part. Not in the road's reflection, and fewer of them when the camera is high.
- **Depth of field:** a single-pass gather at half size (Gustafsson 2018). The sheet's `ap` and `fx` say how strong and how deep; the rickshaw is always sharp, the market's signs too, the finale becomes a miniature.
- **Take the wheel** is an addition, never a replacement: the scrolled ride is unchanged, and scrolling also drives while driving. The rickshaw keeps to its carriageway (the median and kerb are walls) and drives through the set pieces of whichever stretch of road it is on.
- **Postcards and the welcome banner** are small things people share. The banner reads the city Vercel already knows from the connection; nothing is stored.
- **Not done, by choice:** a black-and-yellow taxi (the car model's paint is not separable), a bus and a banyan tree (heavy for what they add), the AI agent (it needs a paid or keyed model; the free in-browser options are too large or too unreliable).
- **After an independent review (22 December):** scrolling while driving is a proportional pedal that returns to zero, so the rickshaw coasts to a stop when you stop scrolling; hands off the wheel, the agent keeps its lane through the bends; only cars it runs into stop it (no phantom cars where traffic is hidden, no towing); the meter shows km/h to one decimal because its point is fixed; the crowd is baked in small pieces between frames. Known and left: a faint seam across the road where the loop closes, seen only when driving past the chai stall.
