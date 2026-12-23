import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Qehba : clients, commandes et créances",
    short_name: "Qehba",
    description: "Gérez vos clients, commandes, versements et créances.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nouvelle commande", url: "/commandes?d=order-form:new" },
      { name: "Nouveau versement", url: "/encaissements?d=payment-form:new" },
      { name: "Créances", url: "/creances" },
    ],
  };
}
