import Link from "next/link";
import { Logo } from "@/components/Logo";
import { lerConfiguracao } from "@/lib/configuracao";
import { exigirAdmin } from "@/lib/sessao";

export default async function LayoutAdmin({ children }: { children: React.ReactNode }) {
  await exigirAdmin();
  const cfg = await lerConfiguracao();
  return (
    <>
      <header className="topo">
        <div className="container" style={{ flexWrap: "wrap", gap: ".75rem" }}>
          <Link href="/admin" className="marca"><Logo /> Painel</Link>
          {cfg.primeiro_acesso_concluido && (
            <nav className="menu-admin">
              <Link href="/admin">Visão geral</Link>
              <Link href="/admin/clientes">Clientes</Link>
              <Link href="/admin/leads">Leads</Link>
              <Link href="/admin/precos">Preços</Link>
              <Link href="/admin/configuracoes">Configurações</Link>
              <Link href="/inicio" style={{ color: "var(--dourado)" }}>Minhas notas</Link>
            </nav>
          )}
        </div>
      </header>
      <main className="container" style={{ maxWidth: 1100 }}>{children}</main>
    </>
  );
}
