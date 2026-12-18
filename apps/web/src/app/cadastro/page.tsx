import Link from "next/link";
import { Logo } from "@/components/Logo";
import { lerConfiguracao } from "@/lib/configuracao";
import { empresaAtual } from "@/lib/empresas";
import { exigirUsuario } from "@/lib/sessao";
import { Assistente } from "./Assistente";

export const dynamic = "force-dynamic";

export default async function Cadastro() {
  const perfil = await exigirUsuario();
  const { atual } = await empresaAtual();
  const cfg = await lerConfiguracao();
  return (
    <>
      <header className="topo"><div className="container"><Link href="/inicio" className="marca"><Logo /> {cfg.nome_produto}</Link></div></header>
      <main className="container" style={{ maxWidth: 640 }}>
        <Assistente empresaInicial={atual} emailLogin={perfil.email_login} precos={cfg.precos} />
      </main>
    </>
  );
}
