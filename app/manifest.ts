import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "AI Girlfriend - Super AI Companion",
    short_name: "AI GF",
    description:
      "Four independent virtual AI companions with isolated memory, voice controls, offline support, business ledger, and entertainment tools.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#140833",
    theme_color: "#ff2d95",
    categories: ["lifestyle", "productivity", "entertainment"],
    icons: [
      {
        src: "/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
