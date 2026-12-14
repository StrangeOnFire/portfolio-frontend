// /robots.txt. Everyone may read everything, AI crawlers included: being found and quoted is the point.
import { site } from "../data/site.mjs";

export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${site.url}/sitemap.xml`,
  };
}
