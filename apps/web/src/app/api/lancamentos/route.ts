import { randomUUID } from "node:crypto";
import { z } from "zod";
import { CATEGORIAS, categorizar } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { ErroHttp, exigirUsuarioApi, respostaErro } from "@/lib/sessao";
import { supabaseDoUsuario } from "@/lib/supabase/servidor";

const Entrada = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
  descricao: z.string().trim().min(1, "Escreva uma descrição.").max(300),
  valorCentavos: z.number().int().positive("Informe um valor maior que zero."),
  tipo: z.enum(["entrada", "saida"]),
  categoria: z.enum(CATEGORIAS as [string, ...string[]]).optional(),
});

/** Lançamento manual (dinheiro em espécie, conta que não está no extrato etc.). */
export async function POST(req: Request) {
  try {
    await exigirUsuarioApi();
    const { atual } = await empresaAtual();
    if (!atual) throw new ErroHttp(404, "Cadastre sua empresa primeiro.");
    const b = Entrada.parse(await req.json());
    const valor = b.tipo === "entrada" ? b.valorCentavos : -b.valorCentavos;
    const { data, error } = await (await supabaseDoUsuario()).from("lancamentos").insert({
      empresa_id: atual.id, origem: "manual", data: b.data, descricao: b.descricao, valor_centavos: valor,
      categoria: b.categoria ?? categorizar(b.descricao, valor), chave: `manual:${randomUUID()}`,
    }).select("id").single();
    if (error) throw error;
    return Response.json(data);
  } catch (e) {
    return respostaErro(e);
  }
}
