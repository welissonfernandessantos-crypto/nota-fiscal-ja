import Link from "next/link";
import { formatarBRL, percentualDoLimite, progressoCadastro, type EtapaCadastro } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { exigirUsuario } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const perfil = await exigirUsuario();
  const { atual: empresa } = await empresaAtual();
  if (!empresa) return null;
  const sb = await supabaseDoUsuario();
  const agora = new Date();
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString();
  const inicioMesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1).toISOString();
  const inicioAno = new Date(agora.getFullYear(), 0, 1).toISOString();
  const { data: notas } = await sb.from("notas").select("status, valor_centavos, valor_iss_centavos, iss_retido, emitida_em").eq("empresa_id", empresa.id).gte("criada_em", inicioMesAnterior < inicioAno ? inicioMesAnterior : inicioAno);
  const autorizadas = (notas ?? []).filter((n) => n.status === "autorizada" && n.emitida_em);
  const soma = (desde: string, ate?: string) => autorizadas.filter((n) => n.emitida_em >= desde && (!ate || n.emitida_em < ate)).reduce((s, n) => s + Number(n.valor_centavos ?? 0), 0);
  const mes = soma(inicioMes);
  const mesAnterior = soma(inicioMesAnterior, inicioMes);
  const ano = soma(inicioAno);
  const doMes = (notas ?? []).filter((n) => (n.emitida_em ?? "") >= inicioMes);
  const issMes = doMes.filter((n) => n.status === "autorizada").reduce((s, n) => s + Number(n.valor_iss_centavos ?? 0), 0);
  const limite = empresa.regime === "mei" || empresa.regime === "simples" ? percentualDoLimite(empresa.regime, ano) : null;
  const progresso = progressoCadastro({ etapasConcluidas: empresa.etapas_concluidas as EtapaCadastro[] });
  const { data: modelos } = await sb.from("modelos").select("id, nome, dia_recorrencia").eq("empresa_id", empresa.id).eq("ativo", true).not("dia_recorrencia", "is", null);

  return (
    <>
      <h1>Olá{perfil.nome ? `, ${perfil.nome.split(" ")[0]}` : ""}</h1>
      {progresso < 100 && (
        <Link href="/cadastro" className="cartao" style={{ display: "block", textDecoration: "none" }}>
          <strong>Cadastro {progresso}%</strong> <span className="suave">· toque para completar</span>
          <div className="barra-progresso" style={{ marginTop: ".5rem" }}><div style={{ width: `${progresso}%` }} /></div>
        </Link>
      )}
      <div className="grade">
        <div className="cartao">
          <div className="suave">Faturamento do mês</div>
          <div className="numero">{formatarBRL(mes)}</div>
          <div className="suave" style={{ fontSize: ".85rem" }}>Mês passado: {formatarBRL(mesAnterior)}</div>
        </div>
        <div className="cartao">
          <div className="suave">Faturamento do ano</div>
          <div className="numero">{formatarBRL(ano)}</div>
          {limite != null && (
            <>
              <div className="barra-progresso" style={{ marginTop: ".5rem" }}><div style={{ width: `${Math.min(limite, 100)}%`, background: limite >= 80 ? "var(--erro)" : undefined }} /></div>
              <div className={limite >= 80 ? "erro" : "suave"} style={{ fontSize: ".85rem" }}>{limite.toFixed(0)}% do limite do {empresa.regime === "mei" ? "MEI" : "Simples"}</div>
            </>
          )}
        </div>
        <div className="cartao">
          <div className="suave">Notas no mês</div>
          <div className="numero">{doMes.filter((n) => n.status === "autorizada").length}</div>
          <div className="suave" style={{ fontSize: ".85rem" }}>
            {doMes.filter((n) => n.status === "rejeitada").length} rejeitadas · {doMes.filter((n) => n.status === "cancelada").length} canceladas
          </div>
        </div>
        <div className="cartao">
          <div className="suave">ISS destacado no mês</div>
          <div className="numero">{formatarBRL(issMes)}</div>
        </div>
      </div>
      {perfil.notas_gratis_restantes > 0 && <p className="suave">Você ainda tem {perfil.notas_gratis_restantes} nota(s) grátis.</p>}
      {(modelos ?? []).length > 0 && (
        <div className="cartao">
          <h3>Notas recorrentes</h3>
          {(modelos ?? []).map((m) => <div key={m.id}>{m.nome} · todo dia {m.dia_recorrencia}</div>)}
        </div>
      )}
      <Link href="/emitir" className="botao botao-principal" style={{ width: "100%" }}>Emitir nota</Link>
    </>
  );
}
