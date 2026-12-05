import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["yt-search", "youtubei.js"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
