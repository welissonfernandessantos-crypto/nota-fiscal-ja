import { lerConfiguracao } from "@/lib/configuracao";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  const cfg = await lerConfiguracao();
  return (
    <main className="container" style={{ maxWidth: 760 }}>
      <h1>Termos de uso</h1>
      <div style={{ whiteSpace: "pre-wrap" }}>{cfg.termos_uso ?? "Texto ainda não publicado pelo administrador."}</div>
    </main>
  );
}
