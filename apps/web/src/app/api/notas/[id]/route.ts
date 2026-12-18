import { camposFaltantes, mesclarRascunho, RascunhoNotaSchema } from "@nfj/core";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario, supabaseServico } from "@/lib/supabase/servidor";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  try {
    await exigirUsuarioApi();
    const { id } = await params;
    const { data } = await (await supabaseDoUsuario()).from("notas").select("id, status, rascunho, valor_centavos, valor_iss_centavos, chave_acesso, erros, cobranca, emitida_em, pagamento_id").eq("id", id).single();
    if (!data) throw new ErroHttp(404, "Nota não encontrada.");
    return Response.json(data);
  } catch (e) {
    return respostaErro(e);
  }
}

/** Edição direta de campos no cartão de resumo (um toque, sem passar pela IA). */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const perfil = await exigirUsuarioApi();
    const { id } = await params;
    const parcial = RascunhoNotaSchema.partial().parse(await req.json());
    const db = supabaseServico();
    const { data: nota } = await db.from("notas").select("rascunho, status, empresas(dono_id)").eq("id", id).single<{ rascunho: unknown; status: string; empresas: { dono_id: string } }>();
    if (!nota || nota.empresas.dono_id !== perfil.id) throw new ErroHttp(404, "Nota não encontrada.");
    if (!["rascunho", "rejeitada"].includes(nota.status)) throw new ErroHttp(409, "Esta nota não pode mais ser editada.");
    const rascunho = mesclarRascunho(RascunhoNotaSchema.parse(nota.rascunho), parcial);
    await db.from("notas").update({ rascunho }).eq("id", id);
    return Response.json({ rascunho, faltam: camposFaltantes(rascunho) });
  } catch (e) {
    return respostaErro(e);
  }
}

