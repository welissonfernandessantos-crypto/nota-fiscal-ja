import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nota Fiscal Já",
  description: "Emita nota fiscal de serviço conversando, em menos de um minuto.",
};

export const viewport: Viewport = { themeColor: "#1B3A6B", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
