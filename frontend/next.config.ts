import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge sits on top of the presenter bar's first control.
  devIndicators: false,
  async redirects() {
    return [{ source: "/", destination: "/en/console", permanent: false }];
  },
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
