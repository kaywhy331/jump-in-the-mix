import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Jump in the Mix",
    short_name: "JITM",
    description: "A client follow-up app for independent professionals: follow-up plans, message templates, and reminders you review and send yourself.",
    start_url: "/jumps?source=pwa",
    scope: "/",
    display: "standalone",
    background_color: "#f7f7fb",
    theme_color: "#5d4cf2",
    orientation: "portrait-primary",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icon-192.png?v=4", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png?v=4", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png?v=4", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ],
    share_target: {
      action: "/jumps/share", method: "POST", enctype: "application/x-www-form-urlencoded",
      params: { text: "text", title: "title", url: "url" }
    },
    shortcuts: [
      { name: "Quick Add", short_name: "Quick Add", url: "/jumps/capture", icons: [{ src: "/icon-192.png?v=4", sizes: "192x192" }] },
      { name: "Today", short_name: "Today", url: "/jumps", icons: [{ src: "/icon-192.png?v=4", sizes: "192x192" }] },
      { name: "Add a person", short_name: "Add", url: "/contacts/new", icons: [{ src: "/icon-192.png?v=4", sizes: "192x192" }] }
    ]
  };
}
