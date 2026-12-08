import type { MetadataRoute } from "next";

/**
 * Manifesto do app: permite "Adicionar à tela inicial" no celular (útil para frentistas),
 * abrindo o CaptaFrota em tela cheia com o ícone próprio.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CaptaFrota",
    short_name: "CaptaFrota",
    description: "Captações e oportunidades comerciais de postos",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0f766e",
    lang: "pt-BR",
    icons: [
      { src: "/brand/captafrota-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/captafrota-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/captafrota.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
