import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aisle Walk",
    short_name: "Aisle Walk",
    start_url: "/",
    display: "standalone",
    background_color: "#f3f4f1",
    theme_color: "#0f5f52",
    icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }],
  };
}
