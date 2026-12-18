import { z } from "zod";
import { lerConfiguracao } from "@/lib/configuracao";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

const Entrada = z.object({
  nome: z.string().max(120).optional(),
  email: z.string().email().optional(),
  whatsapp: z.string().max(20).optional(),
  meio: z.enum(["email", "whatsapp", "link"]),
});

/** Admin e clientes convidam pessoas. Cada convite tem um link inteligente e vira lead no painel. */
export async function POST(req: Request) {
  try {
    const perfil = await exigirUsuarioApi();
    const dados = Entrada.parse(await req.json());
    const { data, error } = await (await supabaseDoUsuario()).from("convites").insert({ ...dados, convidado_por: perfil.id }).select("id, codigo").single();
    if (error) throw error;
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
    const link = `${site}/c/${data.codigo}`;
    const cfg = await lerConfiguracao();
    const texto = (cfg.textos_convite.whatsapp ?? `Estou usando o ${cfg.nome_produto} para emitir nota fiscal conversando. Baixe aqui: {link}`).replace("{link}", link);
    const whatsapp = dados.meio === "whatsapp" ? `https://wa.me/${(dados.whatsapp ?? "").replace(/\D/g, "")}?text=${encodeURIComponent(texto)}` : null;
    // O envio por e-mail entra quando o administrador cadastrar o provedor de e-mail.
    return Response.json({ id: data.id, link, texto, whatsapp });
  } catch (e) {
    return respostaErro(e);
  }
}

export async function GET() {
  try {
    await exigirUsuarioApi();
    const { data } = await (await supabaseDoUsuario()).from("convites").select("id, nome, email, whatsapp, meio, status, criado_em").order("criado_em", { ascending: false });
    return Response.json(data ?? []);
  } catch (e) {
    return respostaErro(e);
  }
}
