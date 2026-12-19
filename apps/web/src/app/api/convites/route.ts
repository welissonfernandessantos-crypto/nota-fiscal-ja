import { z } from "zod";
import { linkWhatsapp, textoConvite, whatsappBrasil } from "@nfj/core";
import { urlSite } from "@/lib/pagamentos/url";
import { lerConfiguracao } from "@/lib/configuracao";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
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
    if (dados.meio === "whatsapp") {
      // Guarda e usa o número completo: 55 + DDD + celular com o 9.
      const numero = whatsappBrasil(dados.whatsapp ?? "");
      if (!numero) throw new ErroHttp(400, "Confira o WhatsApp: use DDD + número do celular, por exemplo (19) 95152-9853.");
      dados.whatsapp = numero;
    }
    const { data, error } = await (await supabaseDoUsuario()).from("convites").insert({ ...dados, convidado_por: perfil.id }).select("id, codigo").single();
    if (error) throw error;
    const site = urlSite() || new URL(req.url).origin;
    const link = `${site}/c/${data.codigo}`;
    const cfg = await lerConfiguracao();
    // Mensagem pronta (WhatsApp e e-mail), sempre com o link do convite.
    const modelo = dados.meio === "email" ? cfg.textos_convite.email?.trim() || cfg.textos_convite.whatsapp : cfg.textos_convite.whatsapp;
    const texto = textoConvite({ modelo, produto: cfg.nome_produto, link, nome: dados.nome });
    const assunto = `Convite para o ${cfg.nome_produto}`;
    const whatsapp = dados.meio === "whatsapp" ? linkWhatsapp(dados.whatsapp!, texto) : null;
    // O envio por e-mail entra quando o administrador cadastrar o provedor de e-mail.
    return Response.json({ id: data.id, link, texto, assunto, whatsapp });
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
