// What this device should be asked to draw: { tier: "high" | "medium" | "low" }, or for still pictures
// { why } in a few words (they are counted, see src/components/track.js).
export function pickTier() {
  const ask = new URLSearchParams(location.search).get("tier");
  if (["high", "medium", "low"].includes(ask)) return { tier: ask };
  if (ask === "still") return { why: "asked for" };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return { why: "reduced motion" };
  if (navigator.connection?.saveData) return { why: "data saver" };

  let gpu = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return { why: "no WebGL 2" };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    // The picture is drawn in high dynamic range first; every WebGL 2 phone and laptop can, bar a few.
    const hdr = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096 || !hdr) return { why: "weak graphics" };
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    return { why: "no WebGL 2" };
  }
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return { why: "software graphics" };

  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  if (matchMedia("(pointer: coarse)").matches) return { tier: cores <= 4 || memory <= 3 ? "low" : "medium" };
  // Graphics built into the processor
  if (/intel(?!.*arc)|radeon\(tm\) (vega|graphics)|mali|adreno|powervr|videocore/i.test(gpu) || cores <= 4) return { tier: "medium" };
  return { tier: "high" };
}
