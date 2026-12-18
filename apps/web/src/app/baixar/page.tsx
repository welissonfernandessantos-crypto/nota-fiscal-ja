import QRCode from "qrcode";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { lerConfiguracao } from "@/lib/configuracao";

export const dynamic = "force-dynamic";

/** Página pública de downloads: lojas, QR Code e opção de usar no navegador. */
export default async function Baixar() {
  const cfg = await lerConfiguracao();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const qr = await QRCode.toDataURL(`${site}/baixar`, { margin: 1, width: 220, color: { dark: "#1B3A6B", light: "#FFFFFF" } });
  return (
    <main className="container" style={{ maxWidth: 520, textAlign: "center", paddingTop: "3rem" }}>
      <Logo tamanho={72} />
      <h1 style={{ marginTop: "1rem" }}>Baixe o {cfg.nome_produto}</h1>
      <div style={{ display: "flex", flexDirection: "column", gap: ".75rem", margin: "1.5rem 0" }}>
        {cfg.links_lojas.android && <a className="botao botao-escuro" href={cfg.links_lojas.android}>Baixar na Google Play</a>}
        {cfg.links_lojas.ios && <a className="botao botao-escuro" href={cfg.links_lojas.ios}>Baixar na App Store</a>}
        <Link className="botao botao-principal" href="/entrar">Usar no navegador</Link>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="QR Code para baixar o app" width={220} height={220} />
      <p className="suave">Aponte a câmera do celular para o código.</p>
    </main>
  );
}
