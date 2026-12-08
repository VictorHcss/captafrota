import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/toaster";
import "./globals.css";

// Geist: sans moderna e muito legível em telas pequenas; Mono para CNPJs e códigos.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  // "Caixa de entrada · CaptaFrota" etc. As páginas definem só a primeira parte.
  title: { default: "CaptaFrota", template: "%s · CaptaFrota" },
  description: "Plataforma para gestão de captações e oportunidades comerciais",
  applicationName: "CaptaFrota",
  // Ícones: src/app/icon.svg, favicon.ico e apple-icon.png (gerados por scripts/build-brand.mjs).
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0f766e" },
    { media: "(prefers-color-scheme: dark)", color: "#040d1a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
