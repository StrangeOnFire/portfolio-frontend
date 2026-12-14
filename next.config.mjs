import { site } from "./src/data/site.mjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The live site has one address. Its vercel.app addresses send people and search engines there, so the
  // same page is never indexed twice. Only on the live build: previews must stay where they are.
  async redirects() {
    if (process.env.VERCEL_ENV !== "production") return [];
    return [{ source: "/:path*", has: [{ type: "host", value: ".*\\.vercel\\.app" }], destination: `${site.url}/:path*`, permanent: true }];
  },
  // The 3D world's files keep their names, so let browsers hold them for a day and refresh in the background.
  async headers() {
    return [
      {
        source: "/world/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
