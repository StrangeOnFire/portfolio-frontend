// /sitemap.xml. One page, last changed on site.updated.
import { site } from "../data/site.mjs";

export default function sitemap() {
  return [
    { url: `${site.url}/`, lastModified: site.updated },
  ];
}
