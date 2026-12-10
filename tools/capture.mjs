#!/usr/bin/env node
// capture.mjs: walk a scroll-driven or explorable 3D site, save a screenshot at each step,
// and measure what the budgets are written in: bytes transferred, requests, frame times,
// renderer statistics and console errors. Exits 1 when a budget passed as a flag is broken.
//
// Needs Node 18+ and Playwright (npm i -D playwright && npx playwright install chromium).
// If Playwright's own browser is missing it falls back to an installed Google Chrome.
//
// Works on any site. It is most precise when the site exposes this optional hook:
//   window.__world = { renderAt(p) { /* render progress p in 0..1, no damping */ },
//                      info() { return { calls, triangles, geometries, textures, dpr, tier, backend } } }

import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const HELP = `
Usage: node capture.mjs <url> [options]

Capture
  --out <dir>          Output folder for screenshots and report.json   (default .capture)
  --steps <n>          Captures along the journey, first to last       (default 8)
  --device <name>      desktop | phone | both                          (default both)
  --mode <name>        auto | scroll | wheel                           (default auto)
                       scroll moves the page's native scroll; wheel sends wheel events,
                       for sites with virtual scroll. auto picks scroll when the page scrolls.
  --gate <selector>    Click this element after load (an "Enter" button) before the journey
  --load-wait <ms>     Wait after load and after the gate              (default 2500)
  --move-ms <ms>       Duration of the move between steps              (default 900)
  --settle <ms>        Wait after each move before the screenshot      (default 700)
  --wheel-px <px>      Wheel distance per step in wheel mode           (default 1500)
  --throttle <rate>    Slow the CPU by this factor (4 is a rough mid-range phone)
  --headed             Show the browser. Use it when headless has no GPU

Budgets (any breach makes the script exit 1)
  --max-mb <n>         Megabytes transferred over the whole journey
  --max-load-mb <n>    Megabytes transferred by the end of load (first screen)
  --max-requests <n>   Requests over the whole journey
  --max-frame-ms <n>   Average frame time while moving
  --max-calls <n>      Draw calls per frame       (needs window.__world.info)
  --max-triangles <n>  Triangles per frame        (needs window.__world.info)
  --max-errors <n>     Console errors and page errors                  (default: not checked)

Other
  --json               Print the report as JSON only
  --help               Show this text

Measure a production build, not a dev server. Frame times from a headless browser without
a GPU are meaningless; the script says so when it detects software rendering.
`;

function parseArgs(argv) {
  const opts = {
    url: null, out: '.capture', steps: 8, device: 'both', mode: 'auto', gate: null,
    loadWait: 2500, moveMs: 900, settle: 700, wheelPx: 1500, throttle: 0, headed: false, json: false,
    maxMb: null, maxLoadMb: null, maxRequests: null, maxFrameMs: null, maxCalls: null, maxTriangles: null, maxErrors: null,
  };
  const numeric = new Set(['steps', 'loadWait', 'moveMs', 'settle', 'wheelPx', 'throttle',
    'maxMb', 'maxLoadMb', 'maxRequests', 'maxFrameMs', 'maxCalls', 'maxTriangles', 'maxErrors']);
  const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { console.log(HELP); process.exit(0); }
    if (a === '--headed') { opts.headed = true; continue; }
    if (a === '--json') { opts.json = true; continue; }
    if (a.startsWith('--')) {
      const key = camel(a.slice(2));
      if (!(key in opts)) { console.error(`Unknown option ${a}. Run with --help.`); process.exit(2); }
      const value = argv[++i];
      if (value === undefined) { console.error(`Option ${a} needs a value.`); process.exit(2); }
      opts[key] = numeric.has(key) ? Number(value) : value;
      if (numeric.has(key) && Number.isNaN(opts[key])) { console.error(`Option ${a} needs a number.`); process.exit(2); }
      continue;
    }
    if (!opts.url) opts.url = a; else { console.error(`Unexpected argument ${a}.`); process.exit(2); }
  }
  if (!opts.url) { console.log(HELP); process.exit(2); }
  if (!['desktop', 'phone', 'both'].includes(opts.device)) { console.error('--device must be desktop, phone or both.'); process.exit(2); }
  if (!['auto', 'scroll', 'wheel'].includes(opts.mode)) { console.error('--mode must be auto, scroll or wheel.'); process.exit(2); }
  if (opts.steps < 2) opts.steps = 2;
  return opts;
}

async function loadPlaywright() {
  // Resolve from the project you run in first, then from beside this script.
  const fromCwd = createRequire(path.join(process.cwd(), 'noop.js'));
  for (const name of ['playwright', 'playwright-core', '@playwright/test']) {
    try { return fromCwd(name); } catch { /* try the next one */ }
  }
  for (const name of ['playwright', 'playwright-core']) {
    try { const m = await import(name); return m.default ?? m; } catch { /* try the next one */ }
  }
  console.error('Playwright is not installed here. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

async function launch(chromium, headed) {
  const args = ['--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-webgpu'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  const base = { headless: !headed, args };
  try { return await chromium.launch(base); }
  catch (first) {
    try { return await chromium.launch({ ...base, channel: 'chrome' }); }
    catch { throw first; }
  }
}

const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, isMobile: false, hasTouch: false },
  phone: {
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  },
};

const stats = (values) => {
  if (!values.length) return { avg: null, p95: null, max: null, frames: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const avg = values.reduce((s, v) => s + v, 0) / values.length;
  const round = (v) => Math.round(v * 10) / 10;
  return { avg: round(avg), p95: round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]), max: round(sorted[sorted.length - 1]), frames: values.length };
};
const mb = (bytes) => Math.round((bytes / 1048576) * 100) / 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Runs in the page: sample frame deltas for a duration, optionally scrolling from one progress to another.
function samplerInPage({ from, to, ms, scroll }) {
  return new Promise((resolve) => {
    const deltas = [];
    let start = null, prev = null;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    function tick(t) {
      if (start === null) { start = t; prev = t; } else { deltas.push(t - prev); prev = t; }
      const k = Math.min(1, (t - start) / ms);
      if (scroll) window.scrollTo(0, (from + (to - from) * k) * max);
      if (k < 1) requestAnimationFrame(tick); else resolve(deltas);
    }
    requestAnimationFrame(tick);
  });
}

async function runDevice(browser, name, opts) {
  const context = await browser.newContext(DEVICES[name]);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  if (opts.throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: opts.throttle });

  let bytes = 0, requests = 0;
  const types = new Map(), byType = {};
  cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type || 'Other'));
  cdp.on('Network.loadingFinished', (e) => {
    requests += 1; bytes += e.encodedDataLength || 0;
    const t = types.get(e.requestId) || 'Other';
    byType[t] = (byType[t] || 0) + (e.encodedDataLength || 0);
  });

  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e.message || e).slice(0, 300)}`));

  const dir = path.join(opts.out, name);
  await mkdir(dir, { recursive: true });
  const shot = async (label) => {
    const file = path.join(dir, `${label}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
    return file;
  };

  await page.goto(opts.url, { waitUntil: 'load', timeout: 60000 });
  await sleep(opts.loadWait);
  const loadBytes = bytes, loadRequests = requests;
  const shots = [await shot('00_load')];

  if (opts.gate) {
    await page.click(opts.gate, { timeout: 10000 });
    await sleep(opts.loadWait);
    shots.push(await shot('01_after_gate'));
  }

  const env = await page.evaluate(() => {
    let gpu = null;
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch { /* no WebGL */ }
    return {
      gpu,
      hook: !!(window.__world && typeof window.__world.renderAt === 'function'),
      hasInfo: !!(window.__world && typeof window.__world.info === 'function'),
      scrollable: document.documentElement.scrollHeight > window.innerHeight + 10,
      canvases: document.querySelectorAll('canvas').length,
    };
  });
  const software = !env.gpu || /swiftshader|llvmpipe|software|basic render/i.test(env.gpu);
  const mode = opts.mode === 'auto' ? (env.scrollable ? 'scroll' : 'wheel') : opts.mode;

  const steps = [];
  const moving = [];
  for (let i = 0; i < opts.steps; i++) {
    const p = i / (opts.steps - 1);
    const prev = i === 0 ? 0 : (i - 1) / (opts.steps - 1);
    let deltas;
    if (i === 0) {
      deltas = await page.evaluate(samplerInPage, { from: 0, to: 0, ms: 600, scroll: mode === 'scroll' });
    } else if (mode === 'scroll') {
      deltas = await page.evaluate(samplerInPage, { from: prev, to: p, ms: opts.moveMs, scroll: true });
    } else {
      const sampling = page.evaluate(samplerInPage, { from: 0, to: 0, ms: opts.moveMs, scroll: false });
      const ticks = 12;
      const { width, height } = DEVICES[name].viewport;
      await page.mouse.move(width / 2, height / 2);
      for (let k = 0; k < ticks; k++) { await page.mouse.wheel(0, opts.wheelPx / ticks); await sleep(opts.moveMs / ticks); }
      deltas = await sampling;
    }
    const frame = stats(deltas.slice(1));
    if (i > 0) moving.push(...deltas.slice(1));
    await sleep(opts.settle);
    if (env.hook && mode === 'scroll') {
      // Render the exact progress with no damping, then let two frames pass.
      await page.evaluate((q) => new Promise((r) => { window.__world.renderAt(q); requestAnimationFrame(() => requestAnimationFrame(r)); }), p);
    }
    const info = env.hasInfo ? await page.evaluate(() => { try { return window.__world.info(); } catch { return null; } }) : null;
    const label = `${String(i + 10).padStart(2, '0')}_step${String(i + 1).padStart(2, '0')}${mode === 'scroll' ? `_p${String(Math.round(p * 100)).padStart(3, '0')}` : ''}`;
    shots.push(await shot(label));
    steps.push({ step: i + 1, progress: mode === 'scroll' ? Math.round(p * 1000) / 1000 : null, frame, info, mbSoFar: mb(bytes) });
  }

  await context.close();
  const calls = steps.map((s) => s.info?.calls).filter((v) => typeof v === 'number');
  const tris = steps.map((s) => s.info?.triangles).filter((v) => typeof v === 'number');
  return {
    device: name, viewport: DEVICES[name].viewport, deviceScaleFactor: DEVICES[name].deviceScaleFactor,
    mode, gpu: env.gpu, softwareRendering: software, hook: env.hook, canvases: env.canvases,
    loadMb: mb(loadBytes), loadRequests, totalMb: mb(bytes), totalRequests: requests,
    mbByType: Object.fromEntries(Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, mb(v)])),
    movingFrame: stats(moving), maxCalls: calls.length ? Math.max(...calls) : null, maxTriangles: tris.length ? Math.max(...tris) : null,
    errors: [...new Set(errors)].slice(0, 20), errorCount: errors.length, steps, screenshots: shots,
  };
}

function checkBudgets(result, opts) {
  const fails = [];
  const over = (label, value, limit, unit = '') => {
    if (limit === null || value === null || value === undefined) return;
    if (value > limit) fails.push(`${result.device}: ${label} ${value}${unit} exceeds the budget of ${limit}${unit}`);
  };
  over('weight of the journey', result.totalMb, opts.maxMb, ' MB');
  over('weight at load', result.loadMb, opts.maxLoadMb, ' MB');
  over('requests', result.totalRequests, opts.maxRequests);
  if (!result.softwareRendering) over('average frame time while moving', result.movingFrame.avg, opts.maxFrameMs, ' ms');
  over('draw calls', result.maxCalls, opts.maxCalls);
  over('triangles', result.maxTriangles, opts.maxTriangles);
  over('console errors', result.errorCount, opts.maxErrors);
  const unmeasured = [];
  if (opts.maxCalls !== null && result.maxCalls === null) unmeasured.push('draw calls');
  if (opts.maxTriangles !== null && result.maxTriangles === null) unmeasured.push('triangles');
  if (opts.maxFrameMs !== null && result.softwareRendering) unmeasured.push('frame time');
  return { fails, unmeasured };
}

function printResult(r, verdict) {
  const line = (s = '') => console.log(s);
  line(`\n${r.device.toUpperCase()}  ${r.viewport.width}x${r.viewport.height} @${r.deviceScaleFactor}x  mode: ${r.mode}  hook: ${r.hook ? 'yes' : 'no'}  canvases: ${r.canvases}`);
  line(`GPU: ${r.gpu ?? 'none (no WebGL)'}${r.softwareRendering ? '   <- software rendering: frame times below are NOT meaningful' : ''}`);
  line(`Weight: ${r.loadMb} MB at load (${r.loadRequests} requests), ${r.totalMb} MB for the journey (${r.totalRequests} requests)`);
  line(`By type (MB): ${Object.entries(r.mbByType).map(([k, v]) => `${k} ${v}`).join(', ') || 'n/a'}`);
  line(`Frames while moving: avg ${r.movingFrame.avg} ms, p95 ${r.movingFrame.p95} ms, max ${r.movingFrame.max} ms over ${r.movingFrame.frames} frames`);
  line('step  progress  avg ms  p95 ms  max ms   calls  triangles  textures  geometries   MB so far');
  for (const s of r.steps) {
    const i = s.info || {};
    const cell = (v, w) => String(v ?? '-').padStart(w);
    line(`${cell(s.step, 4)}  ${cell(s.progress, 8)}  ${cell(s.frame.avg, 6)}  ${cell(s.frame.p95, 6)}  ${cell(s.frame.max, 6)}  ${cell(i.calls, 6)}  ${cell(i.triangles, 9)}  ${cell(i.textures, 8)}  ${cell(i.geometries, 10)}  ${cell(s.mbSoFar, 10)}`);
  }
  if (!r.hook) line('No window.__world hook found: renderer statistics are unavailable and steps follow the damped scroll position.');
  if (r.errorCount) { line(`Console errors (${r.errorCount}):`); for (const e of r.errors) line(`  - ${e}`); } else line('Console errors: none');
  for (const u of verdict.unmeasured) line(`NOT MEASURED: ${u} budget was set but could not be measured on this run.`);
  for (const f of verdict.fails) line(`BUDGET FAIL  ${f}`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { chromium } = await loadPlaywright();
  const browser = await launch(chromium, opts.headed);
  const devices = opts.device === 'both' ? ['desktop', 'phone'] : [opts.device];
  const results = [];
  let failed = false;
  try {
    for (const name of devices) {
      const result = await runDevice(browser, name, opts);
      const verdict = checkBudgets(result, opts);
      result.budgetFailures = verdict.fails;
      result.notMeasured = verdict.unmeasured;
      if (verdict.fails.length) failed = true;
      results.push(result);
      if (!opts.json) printResult(result, verdict);
    }
  } finally {
    await browser.close();
  }
  const report = { url: opts.url, capturedAt: new Date().toISOString(), options: opts, results };
  await mkdir(opts.out, { recursive: true });
  await writeFile(path.join(opts.out, 'report.json'), JSON.stringify(report, null, 2));
  if (opts.json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`\nScreenshots and report.json are in ${path.resolve(opts.out)}`);
    console.log('Open every screenshot and judge it against the spec. Motion is not covered by any capture: a person must watch the running build.');
    console.log(failed ? 'RESULT: one or more budgets failed.' : 'RESULT: no budget failed.');
  }
  process.exit(failed ? 1 : 0);
}

main().catch((err) => { console.error(err?.stack || String(err)); process.exit(2); });
