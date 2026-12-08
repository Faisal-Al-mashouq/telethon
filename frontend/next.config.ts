import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge sits on top of the presenter bar's first control.
  devIndicators: false,
  // Hardening the API's own headers already give its responses. Framing is left open on purpose:
  // the pitch may embed a live screen (see docs/GAPS.md).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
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
