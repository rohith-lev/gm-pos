import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GM Garments — Retail POS",
    short_name: "GM POS",
    description: "Standalone Retail Billing, GST & Counter Cash Management Terminal",
    start_url: "/",
    display: "standalone",
    background_color: "#101116",
    theme_color: "#101116",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
