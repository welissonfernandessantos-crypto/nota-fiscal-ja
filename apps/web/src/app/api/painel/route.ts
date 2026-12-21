import { percentualDoLimite, progressoCadastro, type EtapaCadastro } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";
import { carregarBalanco } from "@/lib/financeiro";
import { lerConfiguracao } from "@/lib/configuracao";

/** Dados da tela Início, Notas e Relatórios do app (iOS/Android). */
export async function GET() {
  try {
    const perfil = await exigirUsuarioApi();
    const { atual: empresa, todas } = await empresaAtual();
    if (!empresa) return Response.json({ perfil, empresa: null, empresas: [] });
    const sb = await supabaseDoUsuario();
    const agora = new Date();
    const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString();
    const inicio12m = new Date(agora.getFullYear(), agora.getMonth() - 11, 1).toISOString();
    const inicioAno = new Date(agora.getFullYear(), 0, 1).toISOString();
    const { data: notas } = await sb.from("notas").select("id, status, rascunho, valor_centavos, valor_iss_centavos, emitida_em, criada_em").eq("empresa_id", empresa.id).neq("status", "rascunho").gte("criada_em", inicio12m).order("criada_em", { ascending: false });
    const aut = (notas ?? []).filter((n) => n.status === "autorizada" && n.emitida_em);
    const soma = (desde: string) => aut.filter((n) => n.emitida_em >= desde).reduce((s, n) => s + Number(n.valor_centavos ?? 0), 0);
    const porMes: Record<string, number> = {};
    for (const n of aut) porMes[String(n.emitida_em).slice(0, 7)] = (porMes[String(n.emitida_em).slice(0, 7)] ?? 0) + Number(n.valor_centavos ?? 0);
    const [caixa, cfg] = await Promise.all([carregarBalanco(empresa.id, 1), lerConfiguracao()]);
    const { data: cert } = await sb.from("certificados_publicos").select("titular, valido_ate").eq("empresa_id", empresa.id).maybeSingle();
    return Response.json({
      perfil,
      empresa,
      empresas: todas.map((e) => ({ id: e.id, razao_social: e.razao_social })),
      certificado: cert,
      progressoCadastro: progressoCadastro({ etapasConcluidas: empresa.etapas_concluidas as EtapaCadastro[], semCnpj: empresa.sem_cnpj }),
      faturamentoMes: soma(inicioMes),
      faturamentoAno: soma(inicioAno),
      notasMes: aut.filter((n) => n.emitida_em >= inicioMes).length,
      issMes: aut.filter((n) => n.emitida_em >= inicioMes).reduce((s, n) => s + Number(n.valor_iss_centavos ?? 0), 0),
      percentualLimite: empresa.regime === "mei" || empresa.regime === "simples" ? percentualDoLimite(empresa.regime, soma(inicioAno)) : null,
      porMes,
      caixaMes: { temExtrato: caixa.temExtrato, entradas: caixa.entradas, saidas: caixa.saidas, resultado: caixa.resultado },
      suporte: { whatsapp: cfg.suporte_whatsapp, email: cfg.suporte_email, produto: cfg.nome_produto },
      notas: (notas ?? []).slice(0, 100).map((n) => ({ id: n.id, status: n.status, valorCentavos: n.valor_centavos, data: n.emitida_em ?? n.criada_em, tomador: (n.rascunho as { tomador?: { nome?: string } }).tomador?.nome ?? null })),
    });
  } catch (e) {
    return respostaErro(e);
  }
}
