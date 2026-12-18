import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AvisoDemo } from "@/components/AvisoDemo";

export const metadata: Metadata = {
  title: "Nota Fiscal Já",
  description: "Emita nota fiscal de serviço conversando, em menos de um minuto.",
};

export const viewport: Viewport = { themeColor: "#1B3A6B", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body><AvisoDemo />{children}</body>
    </html>
  );
}
