import Link from "next/link";
import { formatarBRL } from "@nfj/core";
import { Logo } from "@/components/Logo";
import { lerConfiguracao } from "@/lib/configuracao";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const cfg = await lerConfiguracao();
  const p = cfg.precos;
  return (
    <main>
      <header className="topo">
        <div className="container">
          <Link href="/" className="marca"><Logo /> {cfg.nome_produto}</Link>
          <Link href="/entrar" className="botao botao-principal">Entrar</Link>
        </div>
      </header>
      <section className="container" style={{ paddingTop: "3rem", paddingBottom: "2rem" }}>
        <h1 style={{ fontSize: "2.2rem" }}>Nota fiscal de serviço em menos de 1 minuto, conversando.</h1>
        <p className="suave" style={{ fontSize: "1.15rem", maxWidth: 620 }}>
          Diga para quem é a nota e quanto foi. O assistente preenche tudo, calcula os impostos e emite pelo Sistema Nacional NFS-e com o seu certificado digital.
        </p>
        <div style={{ display: "flex", gap: ".75rem", flexWrap: "wrap", marginTop: "1.5rem" }}>
          <Link href="/entrar" className="botao botao-principal">Começar grátis</Link>
          <Link href="/baixar" className="botao botao-secundario">Baixar o app</Link>
        </div>
        {p.notasGratisNovoCliente > 0 && <p className="suave">As primeiras {p.notasGratisNovoCliente} notas são por nossa conta.</p>}
      </section>
      <section className="container" id="precos">
        <h2>Preços</h2>
        <div className="grade">
          <Link href="/entrar" className="cartao cartao-preco">
            <h3>Avulsa</h3>
            <div className="numero">{p.taxaAvulsa.tipo === "fixa" ? formatarBRL(p.taxaAvulsa.valorCentavos) : `${p.taxaAvulsa.percentual}%`}</div>
            <p className="suave">por nota, sem mensalidade</p>
            <span className="botao botao-secundario">Começar grátis</span>
          </Link>
          {p.planos.filter((pl) => pl.ativo).map((pl) => (
            <Link href={`/assinar/${pl.id}`} className="cartao cartao-preco" key={pl.id}>
              <h3>{pl.nome}</h3>
              <div className="numero">{formatarBRL(pl.precoMensalCentavos)}</div>
              <p className="suave">por mês, até {pl.notasIncluidas} notas{pl.maxCnpjs > 1 ? `, ${pl.maxCnpjs} CNPJs` : ""}. Nota extra: {formatarBRL(pl.excedenteCentavos)}.</p>
              <span className="botao botao-principal">Assinar</span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
