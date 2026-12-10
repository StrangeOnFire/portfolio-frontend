"use client";

// The ride: loads the 3D world after the page has painted, then drives it from the scroll position.
// Nothing here goes through React state once it is running; it writes to the DOM directly.
import { useEffect, useRef } from "react";
import Lenis from "lenis";
import { links, projects, skills } from "../../data/content";
import { pickTier } from "./tier";
import Hud from "./Hud";

const NAMES = [...skills.skillsetOne, ...skills.skillsetTwo, ...skills.skillsetThree];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const CHEATS = ["DIWALI", "MONSOON", "LOVE", "CHAI"];

export default function Ride() {
  const canvas = useRef(null);
  const hud = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    const H = hud.current;
    const beats = [...document.querySelectorAll("[data-beat]")];
    let tops = [], heights = [], vh = 1, alive = true, raf = 0;
    let world = null, sound = null, lenis = null, detach = () => {};

    // ---- where are we? A section number, plus how far through it
    const measure = () => {
      vh = window.innerHeight;
      tops = beats.map((el) => el.getBoundingClientRect().top + window.scrollY);
      heights = beats.map((el) => el.offsetHeight);
    };
    // Four fifths of a section's road goes by while its words hold still; the last fifth while the next ones arrive.
    const place = (y) => {
      let i = beats.length - 1;
      while (i > 0 && y < tops[i]) i--;
      const d = y - tops[i], pin = Math.max(1, heights[i] - vh);
      if (i === beats.length - 1) return i + clamp(d / pin);
      return i + (d <= pin ? 0.8 * clamp(d / pin) : 0.8 + 0.2 * clamp((d - pin) / vh));
    };
    const shown = beats.map(() => NaN);
    const paint = (y) => {
      for (let i = 0; i < beats.length; i++) {
        const q = clamp((y - tops[i]) / Math.max(1, heights[i] - vh), -0.6, 1.6);
        if (q === shown[i]) continue;
        shown[i] = q;
        beats[i].style.setProperty("--q", q.toFixed(4));
      }
    };

    const still = () => {
      root.dataset.mode = "still";
      H?.setMode("still");
    };

    async function start(tier) {
      const el = canvas.current;
      H.setMode("loading");
      const css = getComputedStyle(root);
      const face = (name, fallback) => `${css.getPropertyValue(name).trim() || fallback}, ${fallback}`;
      const fonts = { display: face("--font-display", "sans-serif"), body: face("--font-body", "sans-serif"), neon: face("--font-neon", "sans-serif"), hindi: face("--font-hindi", "sans-serif") };
      const [{ createWorld }, { TIERS }, route] = await Promise.all([
        import("../../world/index.js"),
        import("../../world/quality.js"),
        import("../../world/route.js"),
        ...[["800 40px", fonts.display], ["600 40px", fonts.body], ["400 40px", fonts.neon]].map(([s, f]) => document.fonts.load(`${s} ${f}`).catch(() => {})),
        document.fonts.load(`400 40px ${fonts.hindi}`, "चाय").catch(() => {}),
      ]);
      if (!alive) return;
      world = await createWorld({
        canvas: el,
        quality: TIERS[tier],
        name: "AYUSH KUMAR",
        skills: NAMES,
        images: projects.map((p) => p.imageLink),
        fonts,
        debug: process.env.NODE_ENV !== "production",
        onProgress: (p) => H.setProgress(p),
      });
      if (!alive) return world.dispose();

      const fine = matchMedia("(pointer: fine)").matches;
      lenis = new Lenis({ autoRaf: false, lerp: 0.11, anchors: true });
      measure();
      let b = place(window.scrollY), t0 = performance.now(), last = t0, speed = 0;
      let smooth = 16.7, room = 0, wait = 2, dropped = 0;
      const v = world.cow.position.clone(), top = world.cow.position.clone(), screen = v.clone();

      // Slow device? Draw fewer pixels, quickly. Fast again? Creep back up.
      const adapt = (dt) => {
        const q = world.quality, floor = q.low ? 0.8 : 1;
        smooth += (dt * 1000 - smooth) * (1 - Math.exp(-2 * dt));
        wait = Math.max(0, wait - dt);
        if (smooth > 20.8) {
          room = 0;
          if (!wait && world.dpr > floor) { world.setDpr(Math.max(floor, world.dpr - 0.2)); wait = 1; dropped++; }
          else if (!wait && smooth > 24) { world.lighten(); wait = 3; }
        } else if (smooth < 17.1) {
          room += dt;
          if (room > 8 && dropped < 4 && world.dpr < Math.min(q.dpr, window.devicePixelRatio)) { world.setDpr(world.dpr + 0.1); room = 0; }
        } else room = 0;
      };

      const frame = (now) => {
        if (!alive) return;
        raf = requestAnimationFrame(frame);
        if (document.hidden) return;
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        lenis.raf(now);
        const y = window.scrollY, target = place(y);
        b += (target - b) * (1 - Math.exp(-6.5 * dt));
        const at = world.draw(b, (now - t0) / 1000, dt);
        speed = at.speed;
        paint(y);
        if (settled) adapt(dt);

        // ---- what the page shows about the ride
        const step = b > 3.2 && b < 3.48 ? "see" : b >= 3.48 && b < 3.7 ? "think" : b >= 3.7 && b < 3.97 ? "act" : "";
        if (root.dataset.step !== step) root.dataset.step = step;
        const tone = b < 0.72 ? "day" : "dark";
        if (root.dataset.tone !== tone) root.dataset.tone = tone;
        H.ride({ s: at.s, x: world.car.pos.x, z: world.car.pos.z, b, length: route.L });
        if (b > 4 && b < 5) { let k = world.stalls.findIndex((q) => q.s > at.s + 5); H.skill(k < 0 ? NAMES.length - 1 : k); } else H.skill(-1);
        if (b > 3.3 && b < 3.78) {
          world.project(v.copy(world.cow.position).setY(route.ROAD_Y + 0.9), screen);
          const x = screen.x, yy = screen.y, front = screen.z < 1;
          world.project(top.copy(world.cow.position).setY(route.ROAD_Y + 2.0), screen);
          H.spot(front ? { x, y: yy, h: Math.abs(yy - screen.y) * 2, plan: b > 3.56 } : null);
        } else H.spot(null);
        sound?.update({
          speed, scan: b > 3.22 && b < 3.9 ? 1 : 0, rain: world.state.rainWish ?? clamp((b - 3.95) * 6) * clamp((7 - b) * 0.5),
          sea: clamp((3.1 - b) * 2) + 0.5 * clamp((b - 8) * 2), market: clamp((b - 4) * 4) * clamp((5.1 - b) * 4), tunnel: clamp((b - 3.02) * 12) * clamp((3.95 - b) * 12),
        });
      };

      // Arriving part-way down (a reload, a link to a section)? Then that part has to be ready first.
      let settled = false;
      const rest = world.finish(b).then(() => { settled = true; wait = 2; });
      if (b > 1.3) await rest;
      if (!alive) return;
      world.draw(b, 0, 0); paint(window.scrollY);
      root.dataset.mode = "ride"; H.setMode("ride");
      raf = requestAnimationFrame((n) => { last = n; frame(n); });

      // Any moment can be rendered and measured on demand: tools/capture.mjs relies on this.
      window.__world = {
        renderAt(p) {
          const max = root.scrollHeight - window.innerHeight;
          window.scrollTo(0, p * max); lenis.scrollTo(p * max, { immediate: true, force: true });
          b = place(p * max); paint(p * max); world.draw(b, 12, 0);
        },
        info: () => ({ ...world.info(), b: +b.toFixed(3) }),
        ready: rest,
        world, // for tools/stills.mjs
      };

      // ---- listeners
      let w0 = window.innerWidth, h0 = window.innerHeight;
      const onResize = () => {
        const w = window.innerWidth, h = window.innerHeight;
        measure();
        // A phone's address bar sliding away changes only the height, a little: ignore it, or the picture jumps.
        if (w === w0 && Math.abs(h - h0) < 140 && !fine) return;
        w0 = w; h0 = h; world.resize(w, fine ? h : Math.max(h, screenHeight()));
      };
      const screenHeight = () => canvas.current.getBoundingClientRect().height;
      const onPointer = (e) => { world.pointer.x = (e.clientX / w0) * 2 - 1; world.pointer.y = 1 - (e.clientY / h0) * 2; };
      const onLost = (e) => { e.preventDefault(); alive = false; cancelAnimationFrame(raf); lenis.destroy(); still(); };
      let typed = "";
      const cheat = (code) => {
        if (code === "DIWALI") world.state.fireWish = world.state.fireWish ? 0 : 1;
        if (code === "MONSOON") world.state.rainWish = world.state.rainWish === null ? 1 : null;
        if (code === "LOVE") world.state.glowBoost = world.state.glowBoost ? 0 : 1;
        if (code === "CHAI") lenis.scrollTo("#contact");
        H.toast(`Cheat activated: ${code}`);
      };
      const onKey = (e) => {
        if (e.target.closest?.("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key.length !== 1) return;
        typed = (typed + e.key.toUpperCase()).slice(-10);
        for (const c of CHEATS) if (typed.endsWith(c)) { typed = ""; cheat(c); return; }
      };
      const ro = new ResizeObserver(measure); ro.observe(document.body);
      window.addEventListener("resize", onResize);
      if (fine) window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("keydown", onKey);
      el.addEventListener("webglcontextlost", onLost);
      world.resize(window.innerWidth, fine ? window.innerHeight : screenHeight());

      H.onHorn(async () => {
        if (!sound) { const { createAudio } = await import("../../world/audio.js"); sound = createAudio(); }
        if (!sound.on) { await sound.toggle(true); H.setSound(true); }
        sound.horn(); world.state.honk = 1;
      });
      H.onSound(async () => {
        if (!sound) { const { createAudio } = await import("../../world/audio.js"); sound = createAudio(); }
        H.setSound(await sound.toggle());
      });
      H.onLogo(() => cheat("DIWALI"));
      detach = () => {
        ro.disconnect();
        window.removeEventListener("resize", onResize); window.removeEventListener("pointermove", onPointer); window.removeEventListener("keydown", onKey);
        el.removeEventListener("webglcontextlost", onLost);
      };
      console.log("%cHORN OK PLEASE", "font:800 20px sans-serif;background:#e6f75f;color:#12180f;padding:6px 12px", `\nCheats work here. Try typing ${CHEATS.slice(0, 3).join(", ")}.`);
    }

    const tier = pickTier();
    H.onPlay(() => { H.setMode("loading"); start("medium").catch(still); });
    if (!tier) still();
    else {
      // Let the page paint first; the world is an enhancement.
      const go = () => alive && start(tier).catch((err) => { console.error(err); still(); });
      "requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 600 }) : setTimeout(go, 120);
    }
    return () => {
      alive = false; cancelAnimationFrame(raf); detach(); lenis?.destroy(); world?.dispose(); sound?.ctx.close(); delete window.__world;
    };
  }, []);

  return (
    <>
      <canvas ref={canvas} className="ride" aria-hidden="true" />
      <Hud ref={hud} resume={links.resume} />
    </>
  );
}
