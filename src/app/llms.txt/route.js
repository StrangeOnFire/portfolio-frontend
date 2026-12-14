// /llms.txt: see src/data/seo.js. Made once, at build time.
import { llmsText } from "../../data/seo";

export const dynamic = "force-static";

export function GET() {
  return new Response(llmsText(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
