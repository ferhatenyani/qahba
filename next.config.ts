import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: {
    // Pages only read data the layout already loaded, so revisiting one can reuse it.
    // Every save calls revalidatePath, which clears this cache.
    staleTimes: { dynamic: 300, static: 300 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // Pages removed in the simplified version.
    return [
      { source: "/creances", destination: "/commandes?onglet=anciennes", permanent: false },
      { source: "/encaissements", destination: "/commandes", permanent: false },
      { source: "/produits", destination: "/", permanent: false },
      { source: "/tournees", destination: "/", permanent: false },
      { source: "/depenses", destination: "/", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
