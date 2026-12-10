// What this device should be asked to draw. Returns "high", "medium", "low", or null for still pictures.
export function pickTier() {
  const ask = new URLSearchParams(location.search).get("tier");
  if (["high", "medium", "low"].includes(ask)) return ask;
  if (ask === "still") return null;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  if (navigator.connection?.saveData) return null;

  let gpu = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return null;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    // The picture is drawn in high dynamic range first; every WebGL 2 phone and laptop can, bar a few.
    const hdr = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096 || !hdr) return null;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    return null;
  }
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return null;

  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  if (matchMedia("(pointer: coarse)").matches) return cores <= 4 || memory <= 3 ? "low" : "medium";
  // Graphics built into the processor
  if (/intel(?!.*arc)|radeon\(tm\) (vega|graphics)|mali|adreno|powervr|videocore/i.test(gpu) || cores <= 4) return "medium";
  return "high";
}
