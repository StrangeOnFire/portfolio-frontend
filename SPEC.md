# SPEC: Ayush Kumar, the ride

The single source of truth for this build. Change it by decision, and log the decision in [DECISIONS.md](DECISIONS.md).

## 1. The idea

- **Purpose:** a portfolio for an AI engineer. Visitors (recruiters, founders, engineers) should understand what Ayush does, see three projects, and get in touch.
- **Metaphor:** a self-driving auto-rickshaw carries you along the only road between DATA and ACTION, round a bay that turns out to be a heart.
- **Why:** "I build the layer between 'we have the data' and 'the system actually did something about it.'" The road is that layer. Nobody is driving because an agent is.
- **Mapping:** one market stall = one skill. One billboard and landmark = one project. The last stop = contact. The road's shape = "with love, from India".
- **Look:** a modern open-world game. Photographic skies, wet roads that mirror what is above them, neon, rain. Not illustrated, not abstract.
- **Movement:** native scroll (through Lenis) is the accelerator. Golden hour to moonlit night in one unbroken shot.
- **Taking the wheel:** a button ("Take the wheel" at the start, the steering-wheel icon, the finale) hands the rickshaw to the visitor: scroll, W A S D or arrows, or touch pedals. Esc or "Back to the ride" returns to the scripted ride at the same scroll position. Scrolling always moves the rickshaw, in either mode.
- **Life:** people stroll the sea wall and the market (Microsoft Rocketbox avatars, walk and idle baked into a texture at load), street dogs sleep on the pavements, scooters park along the kerb, kites fly over the sea at golden hour, cars run both ways.
- **Keepsakes:** "Save a postcard" frames whatever is on screen (share sheet on phones, a download on computers). The night market's banner welcomes the visitor by city (from Vercel's location header; nothing stored).
- **Hidden layer:** cheat codes. Type DIWALI, MONSOON, LOVE or CHAI; on touch, tap the logo five times. The little map only draws the road behind you, so the heart gives itself away slowly.

## 2. The journey

`b` is the section number plus how far through it you are. Camera, time, rain and exposure for every `b` are in `src/world/rig.js`.

| b | Section | What you see | Time | Words |
|---|---|---|---|---|
| 0 | arrival | Behind the rickshaw on the sea road, his name standing against the sunset | golden hour | Name, one line |
| 1 | statement | Side-on tracking shot, sea behind | sunset | The layer |
| 2 | about | Drone shot; lamps come on round the bay | dusk | Profession, four traits |
| 3 | how | Tunnel. Lights fail. Lidar view. A cow. The route bends round it | dark | See, think, act |
| 4 | skills | Night market in the rain, one stall per skill | night | 18 skills; the one you are passing lights up |
| 5-7 | stop1-3 | Twinamics (a tower and its digital twin), Bridik (a bridge whose cables light as the gap closes), Ezage (reactions floating off the billboard) | night | One project each |
| 8 | contact | Chai stall on the sea wall | moonlight | Form, e-mail, phone |
| 9 | finale | Crane shot up until the bay is a heart, beating, under fireworks | night | With love, from India; links |

## 3. Look

- **Palette:** lime `#e6f75f`, green `#345b48`, cream `#f6f2e7`, ink `#0c1512`, plate amber `#f2c500`.
- **Type:** Oldschool Grotesk ExtraBold (display), Montserrat (text). Tilt Neon and Yatra One only on signs inside the world.
- **Interface:** borrowed from Indian roads. Highway sign, number plate, auto meter.
- **Bans:** gradient text, emoji, glowing cards, particle fields, a driver in the rickshaw.

## 4. Stack

- three.js 0.187.0, pinned. `WebGLRenderer` and GLSL. Never mix in WebGPU or TSL.
- Next.js 16, React 19. The world is plain modules in `src/world/`, imported after first paint as its own chunk.
- One renderer, one canvas, one loop (`Ride.js`). Lenis is stepped from that loop.

## 5. Budgets (failure conditions)

Measured on a production build with `node tools/capture.mjs`.

| Budget | Phone | Desktop | Measured 2026-12-22 (Apple M5) |
|---|---|---|---|
| Whole visit | 15 MB | 25 MB | 5.6 / 5.7 MB |
| Draw calls, all passes | 120 | 300 | 116 / 166 |
| Triangles, all passes | 900,000 | 2,500,000 | 836,000–922,000 (over, see below) / 2,473,000 |
| Average frame while scrolling | 20 ms | 16.7 ms + 1 | 16.7 / 16.7 ms |
| Worst frame | 33 ms | 50 ms | 16.8 / 16.8 ms |
| Console errors | 0 | 0 | 0 |

The phone triangle budget rose from 700,000 to 900,000 on 22 December for the people, dogs and traffic. The peak is the frame on which the road's reflection is redrawn (every other frame on phones), in the market, and it varies with where the walkers are; it has measured up to 922,000, slightly over. Slow devices lower their resolution and then drop effects on their own. If a real mid-range phone struggles in the market, thin the crowd on the medium tier first.
Phone figures are a phone-sized window on a fast Mac. They have not been checked on a real phone.

## 6. Device tiers

| Tier | Who | What it drops |
|---|---|---|
| high | Desktop | Nothing |
| medium | Phones, older laptops | Contact shadows, paint clearcoat, palm reflections; mirror at 28% every second frame |
| low | Older phones | Mirror, shadows, antialiasing |
| still | No WebGL 2, reduced motion, data saver, no JavaScript | The world. The same page on ten photographs of it, with a button to start the ride |

Force one with `?tier=high`, `medium`, `low` or `still`.

## 7. Content and access

- Every word is server-rendered HTML in `src/components/Journey.js`. Canvas and instruments are `aria-hidden`.
- "Skip the ride" is the first tab stop. The menu jumps to any section.
- The form posts to `/api/contact`, which e-mails via SMTP.

## 8. Still to do

- [ ] A person has watched the whole ride and judged the motion
- [ ] A person has listened to the sound
- [ ] Tested on a mid-range Android phone, and an iPhone in Low Power Mode
- [ ] A person has driven the loop with keys and with touch, and judged the handling
