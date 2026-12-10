/** @type {import('next').NextConfig} */
const nextConfig = {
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
