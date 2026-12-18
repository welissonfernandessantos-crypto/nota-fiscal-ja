import { z } from "zod";
import { registrarAuditoria } from "@/lib/configuracao";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseServico } from "@/lib/supabase/servidor";

const Acao = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("bloquear") }),
  z.object({ acao: z.literal("liberar") }),
  z.object({ acao: z.literal("creditar"), notas: z.number().int().positive().max(1000) }),
  z.object({ acao: z.literal("anotar"), texto: z.string().max(5000) }),
  z.object({ acao: z.literal("corrigir_aliquota"), empresaId: z.string().uuid(), aliquota: z.number().min(0).max(5) }),
]);

/** Ações do administrador na ficha do cliente. Toda ação fica registrada na auditoria. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await exigirUsuarioApi("admin");
    const { id } = await params;
    const a = Acao.parse(await req.json());
    const db = supabaseServico();
    switch (a.acao) {
      case "bloquear":
      case "liberar":
        await db.from("perfis").update({ bloqueado: a.acao === "bloquear" }).eq("id", id).eq("papel", "cliente");
        break;
      case "creditar": {
        const { data } = await db.from("perfis").select("creditos_indicacao").eq("id", id).single();
        await db.from("perfis").update({ creditos_indicacao: (data?.creditos_indicacao ?? 0) + a.notas }).eq("id", id);
        break;
      }
      case "anotar":
        await db.from("perfis").update({ anotacoes_internas: a.texto }).eq("id", id);
        break;
      case "corrigir_aliquota":
        // O cliente é avisado da correção pelo e-mail de avisos (envio entra com o provedor de e-mail).
        await db.from("empresas").update({ aliquota_iss: a.aliquota, aliquota_status: "corrigida_admin" }).eq("id", a.empresaId).eq("dono_id", id);
        break;
    }
    await registrarAuditoria(admin.id, `cliente_${a.acao}`, id, a);
    return Response.json({ ok: true });
  } catch (e) {
    return respostaErro(e);
  }
}
