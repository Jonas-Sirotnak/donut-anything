import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Load the big icon datasets straight from node_modules instead of bundling them.
  serverExternalPackages: [
    "simple-icons",
    "emojilib",
    "@iconify-json/simple-icons",
    "@iconify-json/logos",
    "@iconify-json/game-icons",
    "@iconify-json/flag",
  ],
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
