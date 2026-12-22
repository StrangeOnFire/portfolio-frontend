"use client";

// What sits on the windscreen: the bar at the top, the map, the meter. The map only draws the road
// you have already been down, so its shape stays a secret until the end.
import { useEffect, useImperativeHandle, useRef } from "react";
import { mapX, mapY, svgPath } from "../../world/map.js";

const PATH = svgPath();

// Seven-segment digits, as on a real auto meter.
const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g" };
const LINE = { a: "M2 1H8", b: "M9 2V8", c: "M9 10V16", d: "M2 17H8", e: "M1 10V16", f: "M1 2V8", g: "M2 9H8" };
function Digits({ refs, n, dot }) {
  return (
    <span className="digits" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <svg key={i} viewBox="-1 -1 13 20">
          {Object.entries(LINE).map(([k, d]) => (
            <path key={k} d={d} data-k={k} ref={(el) => { (refs.current[i] ??= {})[k] = el; }} />
          ))}
          {i === n - 1 - dot && <circle cx="11" cy="17.4" r="1" className="on" />}
        </svg>
      ))}
    </span>
  );
}
const show = (refs, text, n) => {
  const s = text.replace(".", "").padStart(n, " ");
  for (let i = 0; i < n; i++) for (const k in refs.current[i]) refs.current[i][k]?.classList.toggle("on", (SEG[s[i]] ?? "").includes(k));
};

export default function Hud({ ref, resume }) {
  const el = useRef(null), clock = useRef(null), trail = useRef(null), dot = useRef(null), spot = useRef(null), toast = useRef(null), sound = useRef(null), bar = useRef(null), pct = useRef(null), fareL = useRef(null), kmL = useRef(null);
  const fare = useRef([]), km = useRef([]);
  const on = useRef({});

  useEffect(() => {
    const f = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true });
    const tick = () => { if (clock.current) clock.current.textContent = `India, ${f.format(new Date())}`; };
    tick();
    const id = setInterval(tick, 10000);
    return () => clearInterval(id);
  }, []);

  useImperativeHandle(ref, () => {
    let lastSkill = -1, lastMeter = "", timer = 0;
    return {
      setMode(m) { if (el.current) el.current.dataset.mode = m; },
      setProgress(p) { if (bar.current) bar.current.style.transform = `scaleX(${p})`; if (pct.current) pct.current.textContent = `${Math.round(p * 100)}%`; },
      setSound(v) { sound.current?.setAttribute("aria-pressed", String(v)); },
      ride({ s, x, z, b, length, drive }) {
        const p = Math.min(1, Math.max(0, (drive ? drive.reach : s) / length)); // driving, the map still only shows road already seen
        trail.current?.setAttribute("stroke-dasharray", `${p} 1`);
        dot.current?.setAttribute("transform", `translate(${mapX(x)} ${mapY(z)})`);
        // Driving, the meter shows speed and distance driven.
        const free = !drive && b > 8.4, key = drive ? `d${drive.kmh.toFixed(1)}|${drive.km.toFixed(2)}` : free ? "free" : s.toFixed(0);
        if (key !== lastMeter) {
          lastMeter = key;
          if (drive) { show(km, drive.km.toFixed(2), 3); show(fare, Math.min(99.9, drive.kmh).toFixed(1), 3); } // the meter's point is fixed: 48.3
          else { show(km, (s / 1000).toFixed(2), 3); show(fare, free ? "000" : (26 + (s / 1000) * 17.1).toFixed(1), 3); }
          if (fareL.current) fareL.current.textContent = drive ? "km/h" : "Fare ₹";
        }
        if (el.current) { el.current.dataset.end = String(!drive && b > 8.96); el.current.dataset.moving = String(!!drive || b > 0.42); el.current.dataset.free = String(free); el.current.dataset.form = String(!drive && b > 8.04 && b < 8.97); }
      },
      skill(i) {
        if (i === lastSkill) return;
        document.querySelector("[data-skill].on")?.classList.remove("on"); lastSkill = i;
        if (i >= 0) document.querySelector(`[data-skill="${i}"]`)?.classList.add("on");
      },
      spot(o) {
        const n = spot.current; if (!n) return;
        n.style.opacity = o ? 1 : 0; if (!o) return;
        const h = o.h * window.innerHeight * 1.05, w = h * 1.3, top = o.y * window.innerHeight - h / 2;
        n.style.width = `${w}px`; n.style.height = `${h}px`; n.style.transform = `translate(${o.x * window.innerWidth - w / 2}px, ${top}px)`;
        n.dataset.plan = String(o.plan); n.dataset.high = String(top < 100); // no room above for its label
      },
      toast(t) { const n = toast.current; n.textContent = t; n.classList.add("on"); clearTimeout(timer); timer = setTimeout(() => n.classList.remove("on"), 2600); },
      onHorn(f) { on.current.horn = f; }, onSound(f) { on.current.sound = f; }, onLogo(f) { on.current.logo = f; }, onPlay(f) { on.current.play = f; },
      onDrive(f) { on.current.drive = f; }, onPad(f) { on.current.pad = f; }, onStop(f) { on.current.stop = f; },
    };
  }, []);

  // Five taps on the logo, for people without a keyboard.
  const taps = useRef([]);
  const tapLogo = (e) => {
    const now = e.timeStamp; taps.current = [...taps.current.filter((t) => now - t < 2500), now];
    if (taps.current.length >= 5) { taps.current = []; on.current.logo?.(); }
  };

  return (
    // data-nosnippet: the meter, menu and loading text are not what a search result should quote.
    <div className="hud" ref={el} data-mode="boot" data-nosnippet="">
      <header className="top">
        <a href="#content" className="logo" aria-label="Ayush Kumar, back to the start" onClick={tapLogo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width="44" height="44" />
        </a>
        <span className="clock" ref={clock}>India</span>
        <nav aria-label="Stops">
          <a href="#skills" data-track="Menu" data-track-to="Skills">Skills</a>
          <a href="#projects" data-track="Menu" data-track-to="Projects">Projects</a>
          <a href="#contact" data-track="Menu" data-track-to="Contact">Contact</a>
          <a href={resume} target="_blank" rel="noopener" data-track="Resume" data-track-from="menu">Resume</a>
        </nav>
      </header>

      <div className="horn">
        <button type="button" className="btn btn-horn" data-track="Horn" onClick={() => on.current.horn?.()}>Horn OK Please</button>
        <small className="when-ride">turns the sound on</small>
        <button type="button" className="btn btn-ghost" data-track="Take the wheel" data-track-from="start" onClick={() => on.current.drive?.("start")}>Take the wheel</button>
        <small className="when-load" role="status"><i><b ref={bar} /></i> starting the engine <span ref={pct}>0%</span></small>
      </div>
      <button type="button" className="btn play" data-track="Play 3D ride" onClick={() => on.current.play?.()}>Play the 3D ride</button>
      <p className="scroll-hint" aria-hidden="true"><b>Keep scrolling</b><b>Scroll</b> <span>↓</span></p>

      <div className="map" aria-hidden="true">
        <svg viewBox="0 0 100 100">
          <path className="ghost" d={PATH} pathLength="1" />
          <path className="trail" d={PATH} pathLength="1" strokeDasharray="0 1" ref={trail} />
          <g ref={dot}><circle r="5.2" className="halo" /><circle r="2.9" /></g>
        </svg>
      </div>

      <div className="side">
        <div className="meter" aria-hidden="true">
          <div><small ref={fareL}>Fare ₹</small><Digits refs={fare} n={3} dot={1} /></div>
          <div><small>km</small><Digits refs={km} n={3} dot={2} /></div>
        </div>
        <button type="button" className="sound wheel" aria-label="Take the wheel" title="Take the wheel" data-track="Take the wheel" data-track-from="corner" onClick={() => on.current.drive?.()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2.2" /><path d="M3.8 10.2c3.2-1 5.3-1 8.2 0M20.2 10.2c-3.2-1-5.3-1-8.2 0M12 14.2V20.5" /></svg>
        </button>
        <button type="button" className="sound top-sound" ref={sound} aria-pressed="false" aria-label="Sound" onClick={() => on.current.sound?.()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9z" /><path className="wave" d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" /><path className="mute" d="M16 9.5l5 5M21 9.5l-5 5" /></svg>
        </button>
      </div>

      {/* Driving: how to, and for touch screens, pedals and a wheel */}
      <div className="driving">
        <div className="drive-top">
          <button type="button" className="btn snap" data-postcard="drive" aria-label="Save a postcard of this view">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.6" /></svg>
          </button>
          <button type="button" className="btn stop-drive" onClick={() => on.current.stop?.()}>Back to the ride</button>
        </div>
        <p className="drive-help">Scroll or <kbd>W</kbd><kbd>S</kbd> to go · <kbd>A</kbd><kbd>D</kbd> or arrows to steer · <kbd>H</kbd> horn · <kbd>P</kbd> postcard · <kbd>Esc</kbd> back</p>
        <div className="pad" aria-hidden="true">
          {[["left", "◀"], ["right", "▶"], ["horn", "HORN"], ["down", "▼"], ["up", "▲"]].map(([k, t]) => (
            <button key={k} type="button" tabIndex={-1} className={`pad-${k}`}
              onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); on.current.pad?.(k, true); }}
              onPointerUp={() => on.current.pad?.(k, false)} onPointerCancel={() => on.current.pad?.(k, false)} onLostPointerCapture={() => on.current.pad?.(k, false)}
              onContextMenu={(e) => e.preventDefault()}>{t}</button>
          ))}
        </div>
      </div>
      <div className="spot" ref={spot} aria-hidden="true"><i /><i /><i /><i /><b><span>COW 0.99</span><span>GO ROUND</span></b></div>
      <p className="toast" ref={toast} role="status" />
    </div>
  );
}
