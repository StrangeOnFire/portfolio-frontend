// Counting what visitors do, with Umami (no cookies). Its script is only on the live site (see
// src/app/layout.js); anywhere else these calls quietly do nothing.
//
// Clicks are counted by marking the element: data-track="GitHub", plus data-track-*="..." for details
// (data-track-from="footer" is sent as { from: "footer" }). Umami's own data-umami-event is not used: on a
// link that opens in the same tab it stops the click and navigates by itself, which breaks the ride's links.

const queue = [];
let timer = 0, tries = 0, dead = false;

// The script arrives a moment after the page: hold what happens before then, for up to a minute.
function flush() {
  const u = window.umami;
  if (u) {
    while (queue.length) { const [m, a] = queue.shift(); try { u[m]?.(...a); } catch {} }
    return;
  }
  if (++tries > 60) { dead = true; queue.length = 0; return; }
  timer = setTimeout(flush, 1000);
}
function call(method, ...args) {
  if (dead || typeof window === "undefined") return;
  queue.push([method, args]);
  clearTimeout(timer);
  flush();
}

/** Count something that happened. */
export const track = (name, data) => call("track", name, data);
/** Something broke that the visitor never sees: send it to Umami's error list. */
export const report = (err) => call("captureException", err);

/** Count clicks on anything marked with data-track. Returns a function that stops counting. */
export function countClicks() {
  const onClick = (e) => {
    const el = e.target.closest?.("[data-track]");
    if (!el) return;
    const data = {};
    for (const [k, v] of Object.entries(el.dataset)) if (k.startsWith("track") && k !== "track") data[k[5].toLowerCase() + k.slice(6)] = v;
    track(el.dataset.track, Object.keys(data).length ? data : undefined);
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}

/** How long something took, in words a dashboard can group. */
export function took(ms) {
  const s = ms / 1000;
  return s < 2 ? "under 2 s" : s < 4 ? "2–4 s" : s < 8 ? "4–8 s" : s < 15 ? "8–15 s" : "over 15 s";
}
