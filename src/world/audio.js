// Sound, made in the browser: no downloads. Engine, sea, rain, a tanpura drone, the tunnel's echo, the horn.
// Nothing plays until the visitor asks for it.
export function createAudio(ctx) {
  const sr = ctx.sampleRate;
  const master = ctx.createGain(); master.gain.value = 0; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; master.connect(comp).connect(ctx.destination);
  const g = (v = 0, to = master) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
  const filt = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
  const buffer = (sec, fn) => { const b = ctx.createBuffer(1, Math.floor(sec * sr), sr), d = b.getChannelData(0); fn(d); return b; };
  const loop = (b, to, rate = 1) => { const n = ctx.createBufferSource(); n.buffer = b; n.loop = true; n.playbackRate.value = rate; n.connect(to); n.start(); return n; };

  // Echo for the tunnel
  const room = ctx.createConvolver(); room.buffer = buffer(1.9, (d) => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); }); const wet = g(0); room.connect(wet);

  // Engine: one second of uneven two-stroke thuds, sped up and slowed down with the road.
  const thud = buffer(1, (d) => { const n = 17; for (let k = 0; k < n; k++) { const at = Math.floor(((k + (k % 3) * 0.06) / n) * sr), a = 0.75 + 0.25 * Math.sin(k * 2.4); for (let i = 0; i < sr * 0.052 && at + i < d.length; i++) { const t = i / sr, e = Math.exp(-t * 78); d[at + i] += a * e * (Math.sin(2 * Math.PI * (94 - t * 480) * t) * 0.9 + (Math.random() * 2 - 1) * 0.32 * Math.exp(-t * 130)); } } });
  const engine = g(0); engine.connect(room); const eLow = filt('lowpass', 620, 0.6, engine), eSrc = loop(thud, eLow, 0.75);
  // Sea and rain from the same noise
  const noise = buffer(4, (d) => { let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.03; b1 = 0.985 * b1 + w * 0.075; b2 = 0.95 * b2 + w * 0.15; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.5; } });
  const sea = g(0), swell = g(0.6, sea); const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.11; lfoG.gain.value = 0.4; lfo.connect(lfoG).connect(swell.gain); lfo.start(); loop(noise, filt('lowpass', 520, 0.3, swell), 0.8);
  const rain = g(0); loop(noise, filt('highpass', 2400, 0.4, rain), 1.35); const crowd = g(0); loop(noise, filt('bandpass', 480, 1.1, crowd), 0.55);
  // Tanpura: four plucked strings, Karplus-Strong, looped.
  const beat = 1.25, strings = [196, 261.63, 261.63, 130.81];
  const drone = buffer(beat * 4, (d) => strings.forEach((f, k) => { const n = Math.round(sr / f), line = new Float32Array(n); for (let i = 0; i < n; i++) line[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / n); let p = 0, prev = 0; const at = Math.floor(k * beat * sr), len = beat * 4 * sr; for (let i = 0; i < len; i++) { const cur = line[p], out = (cur + prev) * 0.4985; line[p] = out; prev = cur; p = (p + 1) % n; const att = Math.min(1, i / (0.03 * sr)), x = out * att; d[(at + i) % d.length] += Math.tanh(x * 2.2) * 0.34; } }));
  const tan = g(0); tan.connect(room); loop(drone, filt('lowpass', 2600, 0.4, tan));

  let on = false, pingAt = 0;
  const set = (p, v, k = 0.12) => p.setTargetAtTime(v, ctx.currentTime, k);
  const tone = (f, t0, dur, vol, type = 'sawtooth', to = master, cut = 2200) => { const o = ctx.createOscillator(), a = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cut; o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0, t0); a.gain.linearRampToValueAtTime(vol, t0 + 0.012); a.gain.setValueAtTime(vol, t0 + dur - 0.03); a.gain.linearRampToValueAtTime(0, t0 + dur); o.connect(lp).connect(a).connect(to); o.start(t0); o.stop(t0 + dur + 0.05); return o; };
  return {
    get on() { return on; },
    async toggle(v = !on) { on = v; if (v) await ctx.resume(); set(master.gain, v ? 0.85 : 0, v ? 0.4 : 0.08); if (!v) setTimeout(() => { if (!on) ctx.suspend(); }, 500); return on; },
    /** Something hit something: a dull thump, louder the harder. */
    bump(k) { if (!on) return; const t = ctx.currentTime, src = ctx.createBufferSource(), a = ctx.createGain(); src.buffer = noise; a.gain.setValueAtTime(0.5 * k, t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.35); src.connect(filt('lowpass', 180, 0.8, a)); a.connect(master); src.start(t, Math.random() * 3, 0.4); tone(70, t, 0.18, 0.25 * k, 'sine', master, 400); },
    /** The tab has gone out of sight, or come back. */
    hidden(v) { if (on) v ? ctx.suspend() : ctx.resume(); },
    horn() { if (!on) return; const t = ctx.currentTime + 0.02, h = g(1); h.connect(room); for (const at of [0, 0.2]) for (const f of [392, 494, 587]) { const o = tone(f, t + at, at ? 0.34 : 0.13, 0.16, 'sawtooth', h, 1700); o.frequency.setValueAtTime(f * 0.94, t + at); o.frequency.linearRampToValueAtTime(f, t + at + 0.04); } },
    /** Once a frame. speed in m/s; sea, rain, market and tunnel 0..1; scan 0..1. */
    update({ speed, sea: s, rain: r, market, tunnel, scan }) {
      if (!on) return; const k = Math.min(1, Math.abs(speed) / 45);
      set(eSrc.playbackRate, 0.72 + k * 1.15, 0.18); set(engine.gain, 0.15 + k * 0.16); set(eLow.frequency, 520 + k * 900);
      set(sea.gain, 0.2 * s, 0.4); set(rain.gain, 0.55 * r, 0.4); set(crowd.gain, 0.16 * market, 0.5); set(wet.gain, 0.04 + 0.55 * tunnel, 0.3); set(tan.gain, 0.055 + 0.03 * (1 - k), 0.6);
      if (scan > 0.5 && ctx.currentTime > pingAt) { pingAt = ctx.currentTime + 1.55; const o = tone(1180, ctx.currentTime, 0.11, 0.035, 'sine', room, 6000); o.frequency.exponentialRampToValueAtTime(760, ctx.currentTime + 0.11); }
    },
    ctx,
  };
}
