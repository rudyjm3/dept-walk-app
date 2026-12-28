import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Department Walk",
    short_name: "Dept Walk",
    start_url: "/",
    display: "standalone",
    background_color: "#12283d",
    theme_color: "#12283d",
    icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png" }],
  };
}
