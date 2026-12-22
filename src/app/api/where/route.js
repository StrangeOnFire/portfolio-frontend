// Which city the visitor is in, so the night market can hang a banner welcoming them.
// Vercel works this out from the connection and passes it on as a header; nothing is stored or logged here.
export function GET(request) {
  const raw = request.headers.get("x-vercel-ip-city");
  let city = null;
  try {
    city = raw ? decodeURIComponent(raw) : null;
  } catch {}
  return Response.json(
    { city, country: request.headers.get("x-vercel-ip-country") },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
