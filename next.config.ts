import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page here is a private, per-request dashboard behind auth (live DB +
  // current time) — nothing benefits from static prerendering, and the opposite
  // (Cache Components' strict "no Date.now() during prerender" rule) just adds
  // friction, so this app opts out rather than threading Suspense/"use cache"
  // boundaries through pages that are never meant to be static.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
