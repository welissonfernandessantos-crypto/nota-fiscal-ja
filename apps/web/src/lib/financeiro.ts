import { montarBalanco, ultimosMeses, type Balanco } from "@nfj/core";
import { supabaseDoUsuario } from "./supabase/servidor";

export interface Lancamento {
  id: string;
  data: string;
  descricao: string;
  valor_centavos: number;
  categoria: string | null;
  origem: "extrato" | "manual";
  importacao_id: string | null;
}

export interface Importacao {
  id: string;
  nome_arquivo: string;
  banco: string | null;
  periodo_inicio: string | null;
  periodo_fim: string | null;
  quantidade: number;
  criado_em: string;
}

/** Balanço dos últimos `quantidade` meses: extrato (entradas/saídas) + notas autorizadas (faturado). */
export async function carregarBalanco(empresaId: string, quantidade: number): Promise<Balanco & { temExtrato: boolean }> {
  const sb = await supabaseDoUsuario();
  const meses = ultimosMeses(quantidade);
  const desde = `${meses[0]}-01`;
  const [{ data: lanc }, { data: notas }, { count }] = await Promise.all([
    sb.from("lancamentos").select("data, valor_centavos, categoria").eq("empresa_id", empresaId).gte("data", desde).limit(20000),
    sb.from("notas").select("valor_centavos, emitida_em").eq("empresa_id", empresaId).eq("status", "autorizada").gte("emitida_em", desde),
    sb.from("lancamentos").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId),
  ]);
  const b = montarBalanco(
    meses,
    (lanc ?? []).map((l) => ({ data: String(l.data), valorCentavos: Number(l.valor_centavos), categoria: l.categoria })),
    (notas ?? []).filter((n) => n.emitida_em).map((n) => ({ data: String(n.emitida_em), valorCentavos: Number(n.valor_centavos ?? 0) })),
  );
  return { ...b, temExtrato: (count ?? 0) > 0 };
}

/** Lançamentos de um mês (AAAA-MM), mais recentes primeiro. */
export async function listarLancamentos(empresaId: string, mes: string): Promise<{ lancamentos: Lancamento[]; importacoes: Importacao[] }> {
  const sb = await supabaseDoUsuario();
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const fim = new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10);
  const [{ data: lancamentos }, { data: importacoes }] = await Promise.all([
    sb.from("lancamentos").select("id, data, descricao, valor_centavos, categoria, origem, importacao_id").eq("empresa_id", empresaId).gte("data", `${mes}-01`).lt("data", fim).order("data", { ascending: false }).order("criado_em", { ascending: false }),
    sb.from("importacoes_extrato").select("id, nome_arquivo, banco, periodo_inicio, periodo_fim, quantidade, criado_em").eq("empresa_id", empresaId).order("criado_em", { ascending: false }).limit(20),
  ]);
  return { lancamentos: (lancamentos ?? []) as Lancamento[], importacoes: (importacoes ?? []) as Importacao[] };
}

export function mesValido(m: string | null | undefined): string {
  if (m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return m;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Bancos mandam CSV/OFX em UTF-8 ou em Windows-1252 (acentos). Tenta o primeiro e cai no segundo. */
export function decodificarArquivo(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
