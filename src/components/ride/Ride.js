"use client";

// The ride: loads the 3D world after the page has painted, then drives it from the scroll position.
// Nothing here goes through React state once it is running; it writes to the DOM directly.
import { useEffect, useRef } from "react";
import Lenis from "lenis";
import { links, projects, skills } from "../../data/content";
import { pickTier } from "./tier";
import { countClicks, report, took, track } from "../track";
import Hud from "./Hud";

const NAMES = [...skills.skillsetOne, ...skills.skillsetTwo, ...skills.skillsetThree];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const CHEATS = ["DIWALI", "MONSOON", "LOVE", "CHAI"];
const LABEL = { statement: "Statement", about: "About", how: "How I do it", skills: "Skills", contact: "Contact", finale: "Finale" };

export default function Ride() {
  const host = useRef(null);
  const hud = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    const H = hud.current;
    const beats = [...document.querySelectorAll("[data-beat]")];
    let tops = [], heights = [], vh = 1, gone = false, lostAt = -Infinity;
    let sound = null, stop = () => {}; // `stop` ends the ride in progress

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

    const still = (why) => {
      track("Still pictures", { why });
      measure();
      const here = Math.min(beats.length - 1, Math.floor(place(window.scrollY)));
      root.dataset.mode = "still";
      H?.setMode("still");
      // The page is far shorter this way: stay with the section you were on.
      if (here > 0) beats[here].scrollIntoView({ behavior: "instant" });
    };
    const fail = (err) => { console.error(err); report(err); stop(); still("error"); };

    // How far down people get: each section counts once a visit, as it crosses the middle of the screen.
    const name = (el, i) => `Reached ${i} ${LABEL[el.dataset.beat] ?? projects[+el.dataset.beat.slice(4) - 1]?.heading ?? el.dataset.beat}`;
    const seen = new Set([beats[0]]);
    const passing = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting && !seen.has(e.target)) { seen.add(e.target); track(name(e.target, beats.indexOf(e.target)), { mode: root.dataset.mode }); }
    }, { rootMargin: "-50% 0px -50% 0px" });
    beats.forEach((el) => passing.observe(el));
    const uncount = countClicks();

    // Sound belongs to the visit, not to any one ride.
    let making = null;
    const audio = () => (making ??= (async () => {
      // Opened before anything is waited for: an iPhone only allows it while the tap is still fresh.
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.resume();
      const { createAudio } = await import("../../world/audio.js");
      sound = createAudio(ctx);
    })());
    const hush = () => { if (sound?.on) { sound.toggle(false); H.setSound(false); } };
    const onHidden = () => sound?.hidden(document.hidden);
    document.addEventListener("visibilitychange", onHidden);

    async function start(tier, how) {
      const began = how === "automatic" ? 0 : performance.now(); // automatic: from the moment the page was asked for
      let alive = true, raf = 0, world = null, lenis = null, detach = () => {};
      // Once the graphics card has dropped a canvas it cannot be drawn on again, so every ride brings its own.
      const el = document.createElement("canvas");
      el.className = "ride";
      host.current.replaceChildren(el);
      stop = () => { alive = false; cancelAnimationFrame(raf); detach(); lenis?.destroy(); world?.dispose(); delete window.__world; if (root.dataset.mode === "drive") root.dataset.mode = "ride"; };
      el.addEventListener("webglcontextlost", () => {
        if (!alive) return;
        stop(); hush(); track("Graphics reset", { quality: tier });
        // It happens, mostly to phones that have been away in another app. Start again; if it happens twice in a minute, give up.
        const twice = performance.now() - lostAt < 60000;
        lostAt = performance.now();
        if (twice) return still("graphics reset twice");
        H.setMode("loading");
        const again = () => { if (!gone) start(tier === "high" ? "medium" : "low", "after a reset").catch(fail); };
        if (document.hidden) document.addEventListener("visibilitychange", again, { once: true });
        else setTimeout(again, 400);
      });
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
      const made = await createWorld({
        canvas: el,
        quality: TIERS[tier],
        name: "AYUSH KUMAR",
        skills: NAMES,
        images: projects.map((p) => p.imageLink),
        fonts,
        debug: process.env.NODE_ENV !== "production",
        onProgress: (p) => H.setProgress(p),
        wanted: () => alive,
      });
      if (!alive) return made?.dispose();
      world = made;

      const fine = matchMedia("(pointer: fine)").matches;
      if (root.dataset.mode === "still") {
        // Started by hand, part-way down the short page: carry on from the same section of the long one.
        const here = beats.findLast((el) => el.getBoundingClientRect().top <= window.innerHeight / 2) ?? beats[0];
        root.dataset.mode = "ride";
        if (here !== beats[0]) window.scrollTo(0, here.getBoundingClientRect().top + window.scrollY + window.innerHeight / 2);
      }
      lenis = new Lenis({ autoRaf: false, lerp: 0.11 });
      measure();
      let b = place(window.scrollY), t0 = performance.now(), last = t0, speed = 0;
      let cutTo = null, then = null, cut = 0; // a jump down the road (where to), or a change of scene (what to do in the dark); how dark it is
      // Taking the wheel: keys held, touch pedals held, kilometres driven.
      const keys = new Set(), pad = {}; let km = 0, push = 0, reach = 0; // push: scrolling while driving still moves the rickshaw, down for forward, up for back
      const held = (...k) => k.some((c) => keys.has(c));
      const input = () => ({ throttle: clamp((held("ArrowUp", "KeyW") || pad.up ? 1 : 0) - (held("ArrowDown", "KeyS") || pad.down ? 1 : 0) + push / 120, -1, 1), steer: (held("ArrowRight", "KeyD") || pad.right ? 1 : 0) - (held("ArrowLeft", "KeyA") || pad.left ? 1 : 0), brake: held("Space") });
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
        let jumped = false;
        if (cutTo !== null || then) {
          cut = Math.min(1, cut + dt / 0.22);
          if (cut === 1) {
            if (cutTo !== null) { lenis.scrollTo(cutTo, { immediate: true, force: true }); b = place(cutTo); cutTo = null; }
            if (then) { const f = then; then = null; f(); }
            jumped = true; delete root.dataset.cut;
          }
        } else if (cut) cut = Math.max(0, cut - dt / 0.55);
        const driving = world.driving, t = (now - t0) / 1000;
        if (driving && !jumped) {
          push *= Math.exp(-3.2 * dt); if (Math.abs(push) < 2) push = 0;
          const hit = world.drive.step(dt, input(), world.traffic.group.visible ? world.traffic.ours(t) : []);
          km += Math.abs(world.drive.car.v) * dt / 1000;
          if (hit > 2) sound?.bump(Math.min(1, hit / 10));
        }
        world.post.uniforms.uFade.value = cut * cut * (3 - 2 * cut);
        const y = window.scrollY, target = place(y);
        b += (target - b) * (1 - Math.exp(-6.5 * dt));
        if (settled) adapt(dt); // before drawing: changing the size of a canvas wipes it
        const at = world.draw(b, t, jumped ? 0 : dt);
        speed = at.speed;
        if (!driving) paint(y);

        // ---- what the page shows about the ride (driving, the part of the ride this stretch of road belongs to)
        const bb = driving ? at.b : b;
        const step = !driving && b > 3.2 && b < 3.48 ? "see" : !driving && b >= 3.48 && b < 3.7 ? "think" : !driving && b >= 3.7 && b < 3.97 ? "act" : "";
        if (root.dataset.step !== step) root.dataset.step = step;
        const tone = (driving ? at.tod < 0.06 && at.b < 2.6 : b < 0.72) ? "day" : "dark";
        if (!driving) reach = Math.max(reach, at.s); else if (Math.abs(at.s - reach) < 60) reach = Math.max(reach, at.s);
        if (root.dataset.tone !== tone) root.dataset.tone = tone;
        H.ride({ s: at.s, x: world.car.pos.x, z: world.car.pos.z, b: bb, length: route.L, drive: driving ? { kmh: Math.abs(at.speed) * 3.6, km, reach } : null });
        if (!driving && b > 4 && b < 5) { let k = world.stalls.findIndex((q) => q.s > at.s + 5); H.skill(k < 0 ? NAMES.length - 1 : k); } else H.skill(-1);
        if (bb > 3.3 && bb < 3.78) {
          world.project(v.copy(world.cow.position).setY(route.ROAD_Y + 0.9), screen);
          const x = screen.x, yy = screen.y, front = screen.z < 1;
          world.project(top.copy(world.cow.position).setY(route.ROAD_Y + 2.0), screen);
          H.spot(front ? { x, y: yy, h: Math.abs(yy - screen.y) * 2, plan: bb > 3.56 } : null);
        } else H.spot(null);
        sound?.update({
          speed, scan: bb > 3.22 && bb < 3.9 ? 1 : 0, rain: world.state.rainWish ?? clamp((bb - 3.95) * 6) * clamp((7 - bb) * 0.5),
          sea: clamp((3.1 - bb) * 2) + 0.5 * clamp((bb - 8) * 2), market: clamp((bb - 4) * 4) * clamp((5.1 - bb) * 4), tunnel: clamp((bb - 3.02) * 12) * clamp((3.95 - bb) * 12),
          city: clamp((bb - 2.2) * 2) * clamp((8.95 - bb) * 3) * (1 - clamp((bb - 3.02) * 12) * clamp((3.95 - bb) * 12)), finale: driving ? 0 : clamp((bb - 8.9) * 3),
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
      track("3D ride", { quality: tier, start: took(performance.now() - began), how });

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
      const screenHeight = () => el.getBoundingClientRect().height;
      const onPointer = (e) => { world.pointer.x = (e.clientX / w0) * 2 - 1; world.pointer.y = 1 - (e.clientY / h0) * 2; };
      const goTo = (to) => {
        const y = Math.round(to.getBoundingClientRect().top + window.scrollY); // Lenis never quite arrives at half a pixel
        // A long way off? Cut to black and back in, as games do, instead of hurling everyone down the road.
        if (Math.abs(place(y) - b) > 1.2) { cutTo = y; root.dataset.cut = ""; } else lenis.scrollTo(y);
        // Anyone using a keyboard carries on from where they have landed, not from the menu.
        const section = to.closest("[data-beat]") ?? to;
        section.tabIndex = -1; section.focus({ preventScroll: true });
      };
      // ---- a postcard of whatever is on screen, framed, to keep or send
      let city = null;
      fetch("/api/where").then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.city && alive) { city = j.city; world.greet(j.city); } }).catch(() => {});
      const postcard = async (from) => {
        const g = world.renderer.domElement;
        world.draw(b, (performance.now() - t0) / 1000, 0); // drawn now and copied at once, before the browser clears it
        const W = g.width, Hh = g.height, m = Math.min(W, Hh), pad = Math.round(m * 0.035), foot = Math.round(m * 0.15);
        const c = document.createElement("canvas"); c.width = W + pad * 2; c.height = Hh + pad * 2 + foot;
        const x = c.getContext("2d"); x.fillStyle = "#f6f2e7"; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, pad, pad);
        const y0 = Hh + pad * 2, k = foot / 100;
        x.fillStyle = "#12281c"; x.textBaseline = "alphabetic";
        x.font = `800 ${Math.round(34 * k)}px ${fonts.display}`; x.fillText("WITH LOVE FROM INDIA", pad, y0 + 42 * k);
        x.font = `600 ${Math.round(17 * k)}px ${fonts.body}`; x.fillStyle = "#3b4a40"; x.fillText("A ride through Ayush Kumar’s portfolio, in an auto with no driver", pad, y0 + 72 * k);
        x.textAlign = "right"; x.fillStyle = "#12281c"; x.font = `800 ${Math.round(26 * k)}px ${fonts.display}`; x.fillText("injeeniyar.com", W + pad, y0 + 40 * k);
        const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" }).format(new Date());
        x.font = `600 ${Math.round(16 * k)}px ${fonts.body}`; x.fillStyle = "#3b4a40"; x.fillText(city ? `Sent to ${city} · ${when}` : when, W + pad, y0 + 70 * k);
        const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.9));
        if (!blob) return;
        const file = new File([blob], "postcard-from-india.jpg", { type: "image/jpeg" });
        track("Postcard", { from });
        // Phones get the share sheet (straight to WhatsApp or Instagram); computers get a file.
        if (!fine && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: "With love from India", url: location.origin }); return; } catch (e) { if (e?.name === "AbortError") return; } }
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        H.toast("Postcard saved");
      };

      // ---- the wheel
      const takeWheel = (from) => {
        if (world.driving || then || cutTo !== null) return;
        document.activeElement?.blur?.(); // or Space would press whatever button was last clicked
        root.dataset.cut = ""; then = () => { world.takeWheel(b); km = 0; push = 0; keys.clear(); root.dataset.mode = "drive"; H.setMode("drive"); lenis.stop(); };
        track("Took the wheel", { from });
      };
      const giveBack = () => {
        if (!world.driving || then) return;
        root.dataset.cut = ""; then = () => { world.giveBack(); keys.clear(); for (const k in pad) pad[k] = false; root.dataset.mode = "ride"; H.setMode("ride"); lenis.start(); };
        track("Stopped driving", { km: km < 0.1 ? "under 0.1" : km < 1 ? "0.1–1" : km < 3 ? "1–3" : "over 3" });
      };
      const DRIVE_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "Space"];
      const onKeyUp = (e) => keys.delete(e.code);
      // Scrolling stays the way to move: while driving, the wheel and a swipe drive it along the road.
      const onWheel = (e) => { if (!world.driving) return; e.preventDefault(); push = clamp(push + e.deltaY * (e.deltaMode === 1 ? 16 : 1), -240, 240); };
      let touchY = null;
      const onTouchStart = (e) => { touchY = world.driving && !e.target.closest?.(".pad, button") ? e.touches[0].clientY : null; };
      const onTouchMove = (e) => { if (touchY === null || !world.driving) return; const y = e.touches[0].clientY; push = clamp(push + (touchY - y) * 2.2, -240, 240); touchY = y; e.preventDefault(); };
      const onBlur = () => { keys.clear(); for (const k in pad) pad[k] = false; };
      const onClick = (e) => {
        if (e.target.closest?.("[data-postcard]")) { e.preventDefault(); postcard(e.target.closest("[data-postcard]").dataset.postcard); return; }
        if (e.target.closest?.("[data-drive]")) { e.preventDefault(); takeWheel(e.target.closest("[data-drive]").dataset.drive || "page"); return; }
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (world.driving && e.target.closest?.('a[href^="#"]')) { e.preventDefault(); giveBack(); return; } // the logo, while driving: back to the ride, where it was left
        const link = e.target.closest?.('a[href^="#"]'), to = link && document.getElementById(link.hash.slice(1));
        if (!to) return;
        e.preventDefault();
        if (link.hash !== location.hash) history.pushState(null, "", link.hash);
        goTo(to);
      };
      let typed = "";
      const cheat = (code) => {
        if (code === "DIWALI") world.state.fireWish = world.state.fireWish ? 0 : 1;
        if (code === "MONSOON") world.state.rainWish = world.state.rainWish === null ? 1 : null;
        if (code === "LOVE") world.state.glowBoost = world.state.glowBoost ? 0 : 1;
        if (code === "CHAI") goTo(document.getElementById("contact"));
        H.toast(`Cheat activated: ${code}`);
        track("Cheat code", { code });
      };
      const onKey = (e) => {
        if (world.driving) {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          if (DRIVE_KEYS.includes(e.code)) { e.preventDefault(); keys.add(e.code); }
          else if (e.code === "KeyH" && !e.repeat) honk();
          else if (e.code === "KeyP" && !e.repeat) postcard("drive");
          else if (e.key === "Escape") giveBack();
          return;
        }
        if (e.key === "Tab") lenis.reset(); // let the browser bring what is focused into view
        if (e.target.closest?.("input, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key.length !== 1) return;
        typed = (typed + e.key.toUpperCase()).slice(-10);
        for (const c of CHEATS) if (typed.endsWith(c)) { typed = ""; cheat(c); return; }
      };
      const ro = new ResizeObserver(measure); ro.observe(document.body);
      window.addEventListener("resize", onResize);
      if (fine) window.addEventListener("pointermove", onPointer, { passive: true });
      window.addEventListener("keydown", onKey);
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("wheel", onWheel, { passive: false });
      window.addEventListener("touchstart", onTouchStart, { passive: true });
      window.addEventListener("touchmove", onTouchMove, { passive: false });
      window.addEventListener("blur", onBlur);
      document.addEventListener("click", onClick);
      world.resize(window.innerWidth, fine ? window.innerHeight : screenHeight());

      const honk = async () => {
        await audio();
        if (!sound.on) { await sound.toggle(true); H.setSound(true); }
        sound.horn(); world.state.honk = 1;
      };
      H.onHorn(honk);
      H.onDrive((from) => takeWheel(from ?? "corner"));
      H.onStop(giveBack);
      H.onPad((k, down) => { if (k === "horn") { if (down) honk(); } else pad[k] = down; });
      H.onSound(async () => {
        await audio();
        const on = await sound.toggle();
        H.setSound(on);
        if (on) track("Sound on");
      });
      H.onLogo(() => cheat("DIWALI"));
      detach = () => {
        ro.disconnect();
        window.removeEventListener("resize", onResize); window.removeEventListener("pointermove", onPointer); window.removeEventListener("keydown", onKey);
        window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", onBlur);
        window.removeEventListener("wheel", onWheel); window.removeEventListener("touchstart", onTouchStart); window.removeEventListener("touchmove", onTouchMove);
        document.removeEventListener("click", onClick); delete root.dataset.cut;
      };
      console.log("%cHORN OK PLEASE", "font:800 20px sans-serif;background:#e6f75f;color:#12180f;padding:6px 12px", `\nCheats work here. Try typing ${CHEATS.slice(0, 3).join(", ")}.`);
    }

    const { tier, why } = pickTier();
    H.onPlay(() => { lostAt = -Infinity; start("medium", "Play button").catch(fail); });
    if (!tier) still(why);
    else {
      // Let the page paint first; the world is an enhancement.
      const go = () => gone || start(tier, "automatic").catch(fail);
      "requestIdleCallback" in window ? requestIdleCallback(go, { timeout: 600 }) : setTimeout(go, 120);
    }
    return () => {
      gone = true; stop(); passing.disconnect(); uncount(); document.removeEventListener("visibilitychange", onHidden); sound?.ctx.close();
    };
  }, []);

  return (
    <>
      <div ref={host} aria-hidden="true" />
      <Hud ref={hud} resume={links.resume} />
    </>
  );
}
