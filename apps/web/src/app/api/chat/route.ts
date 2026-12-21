import { z } from "zod";
import { calcularNota, camposFaltantes, RASCUNHO_VAZIO, RascunhoNotaSchema } from "@nfj/core";
import { lerConfiguracao } from "@/lib/configuracao";
import { modoDemo } from "@/lib/demo";
import { turnoDeEmissao, type ContextoEmpresa, type MensagemChat } from "@/lib/ia";
import { turnoDemo } from "@/lib/ia-demo";
import { lerSegredo } from "@/lib/segredos";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseServico } from "@/lib/supabase/servidor";

const Entrada = z.object({
  empresaId: z.string().uuid(),
  conversaId: z.string().uuid().optional(),
  mensagem: z.string().min(1).max(2000),
});

export async function POST(req: Request) {
  try {
    const perfil = await exigirUsuarioApi();
    const { empresaId, conversaId, mensagem } = Entrada.parse(await req.json());
    const db = supabaseServico();
    const { data: empresa } = await db.from("empresas").select("*").eq("id", empresaId).eq("dono_id", perfil.id).single();
    if (!empresa) throw new ErroHttp(404, "Empresa não encontrada.");
    if (empresa.sem_cnpj) throw new ErroHttp(403, "Para emitir nota fiscal é preciso ter CNPJ.");
    const config = await lerConfiguracao();

    // Limite mensal de gasto com IA definido pelo administrador.
    if (config.ia_limite_mensal_usd > 0) {
      const inicioMes = new Date(); inicioMes.setUTCDate(1); inicioMes.setUTCHours(0, 0, 0, 0);
      const { data: gasto } = await db.from("conversas").select("custo_ia_microdolares").gte("atualizada_em", inicioMes.toISOString());
      const total = (gasto ?? []).reduce((s, c) => s + Number(c.custo_ia_microdolares), 0) / 1e6;
      if (total >= config.ia_limite_mensal_usd) throw new ErroHttp(503, "O assistente está indisponível no momento. Use o formulário para emitir.");
    }

    let conversa: { id: string; mensagens: MensagemChat[]; nota_id: string | null; custo_ia_microdolares: number };
    if (conversaId) {
      const { data } = await db.from("conversas").select("id, mensagens, nota_id, custo_ia_microdolares").eq("id", conversaId).eq("usuario_id", perfil.id).single();
      if (!data) throw new ErroHttp(404, "Conversa não encontrada.");
      conversa = data;
    } else {
      const { data: nota } = await db.from("notas").insert({ empresa_id: empresaId, criada_por: perfil.id, rascunho: RASCUNHO_VAZIO }).select("id").single();
      const { data } = await db.from("conversas").insert({ usuario_id: perfil.id, empresa_id: empresaId, nota_id: nota!.id }).select("id, mensagens, nota_id, custo_ia_microdolares").single();
      conversa = data!;
    }
    const { data: nota } = await db.from("notas").select("id, rascunho, status").eq("id", conversa.nota_id!).single();
    if (!nota) throw new ErroHttp(404, "Nota não encontrada.");

    // Contatos com a última nota de cada um, para a IA reconhecer o tomador e sugerir repetir.
    const { data: contatos } = await db.from("contatos").select("nome, documento").eq("empresa_id", empresaId).order("criado_em", { ascending: false }).limit(40);
    const { data: ultimas } = await db.from("notas").select("rascunho, valor_centavos").eq("empresa_id", empresaId).eq("status", "autorizada").order("emitida_em", { ascending: false }).limit(100);
    const ultimaPorDoc = new Map<string, { descricao: string | null; codigoServico: string | null; valor: number | null }>();
    for (const n of ultimas ?? []) {
      const r = n.rascunho as { tomador?: { documento?: string }; descricao?: string; codigoServico?: string };
      const doc = r.tomador?.documento;
      if (doc && !ultimaPorDoc.has(doc)) ultimaPorDoc.set(doc, { descricao: r.descricao ?? null, codigoServico: r.codigoServico ?? null, valor: n.valor_centavos });
    }

    const contexto = {
      mensagem,
      rascunho: RascunhoNotaSchema.parse(nota.rascunho),
      hoje: new Date().toISOString().slice(0, 10),
      empresa: {
        razaoSocial: empresa.razao_social,
        municipio: empresa.endereco?.municipio ?? null,
        regime: empresa.regime,
        aliquotaIss: empresa.aliquota_iss == null ? null : Number(empresa.aliquota_iss),
        codigoServicoPadrao: empresa.codigo_servico_padrao,
        contatos: (contatos ?? []).map((c) => {
          const u = ultimaPorDoc.get(c.documento);
          return { nome: c.nome, documento: c.documento, ultimoServico: u?.descricao, ultimoCodigo: u?.codigoServico, ultimoValorCentavos: u?.valor };
        }),
      } satisfies ContextoEmpresa,
    };
    // No modo demonstração sem chave cadastrada, um assistente por regras faz o papel da IA.
    const usarDemo = modoDemo() && !(await lerSegredo("anthropic_api_key").catch(() => null));
    const turno = usarDemo
      ? turnoDemo(contexto)
      : await turnoDeEmissao({ ...contexto, modelo: config.ia_modelo, historico: conversa.mensagens });

    const mensagens: MensagemChat[] = [...conversa.mensagens, { papel: "cliente", texto: mensagem }, { papel: "ia", texto: turno.resposta }];
    await db.from("conversas").update({ mensagens, custo_ia_microdolares: conversa.custo_ia_microdolares + turno.custoMicrodolares, atualizada_em: new Date().toISOString() }).eq("id", conversa.id);
    await db.from("notas").update({ rascunho: turno.rascunho }).eq("id", nota.id);

    const faltam = camposFaltantes(turno.rascunho);
    const aliquota = empresa.aliquota_iss == null ? null : Number(empresa.aliquota_iss);
    return Response.json({
      conversaId: conversa.id,
      notaId: nota.id,
      resposta: turno.resposta,
      respostasRapidas: faltam[0]?.respostasRapidas?.length ? faltam[0].respostasRapidas : turno.respostasRapidas,
      rascunho: turno.rascunho,
      faltam,
      calculo: faltam.length === 0 && aliquota != null ? calcularNota(turno.rascunho.valorCentavos!, aliquota, !!turno.rascunho.issRetido) : null,
    });
  } catch (e) {
    return respostaErro(e);
  }
}
