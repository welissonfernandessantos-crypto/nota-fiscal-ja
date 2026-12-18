import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { Abas } from "@/components/Abas";
import { lerConfiguracao } from "@/lib/configuracao";
import { empresaAtual } from "@/lib/empresas";
import { exigirUsuario } from "@/lib/sessao";

export default async function LayoutCliente({ children }: { children: React.ReactNode }) {
  const perfil = await exigirUsuario();
  const cfg = await lerConfiguracao();
  if (perfil.papel === "admin" && !cfg.primeiro_acesso_concluido) redirect("/admin/primeiro-acesso");
  const { atual } = await empresaAtual();
  if (!atual) redirect("/cadastro");
  return (
    <>
      <header className="topo">
        <div className="container">
          <Link href="/inicio" className="marca"><Logo /> {cfg.nome_produto}</Link>
          <span style={{ display: "flex", gap: "1rem", alignItems: "center" }}>
            <span style={{ opacity: .85, fontSize: ".9rem" }}>{atual.nome_fantasia || atual.razao_social}</span>
            {perfil.papel === "admin" && <Link href="/admin" style={{ color: "var(--dourado)" }}>Painel</Link>}
          </span>
        </div>
      </header>
      <main className="container" style={{ paddingBottom: "5rem" }}>{children}</main>
      <Abas />
    </>
  );
}
