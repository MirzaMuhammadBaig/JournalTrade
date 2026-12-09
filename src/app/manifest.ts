import type { MetadataRoute } from "next";

// Lets phones install the journal to the home screen with its own icon and name.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trade Journal",
    short_name: "Journal",
    description: "Personal backtest and trade journal",
    start_url: "/",
    display: "standalone",
    background_color: "#0e1014",
    theme_color: "#0e1014",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
