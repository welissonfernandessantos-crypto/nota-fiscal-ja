import { z } from "zod";
import { iniciarAssinatura } from "@/lib/assinaturas";
import { exigirUsuarioApi, respostaErro } from "@/lib/sessao";

const Entrada = z.object({ planoId: z.string().min(1) });

/** Contratar um plano: devolve o Pix da primeira mensalidade. */
export async function POST(req: Request) {
  try {
    const perfil = await exigirUsuarioApi();
    const { planoId } = Entrada.parse(await req.json());
    return Response.json({ pagamento: await iniciarAssinatura(perfil, planoId) });
  } catch (e) {
    return respostaErro(e);
  }
}
