import { lerConfiguracao } from "@/lib/configuracao";
import { confirmarPagamento } from "@/lib/emissao";
import { gatewayAtual } from "@/lib/pagamentos";
import { supabaseServico } from "@/lib/supabase/servidor";

/** Confirmação de pagamento enviada pelo gateway. O próprio adaptador valida a assinatura. */
export async function POST(req: Request, { params }: { params: Promise<{ gateway: string }> }) {
  const { gateway: nome } = await params;
  const config = await lerConfiguracao();
  const gateway = gatewayAtual(config);
  if (gateway.nome !== nome) return new Response("gateway inativo", { status: 404 });
  const evento = await gateway.lerWebhook(req);
  if (!evento) return new Response("assinatura inválida", { status: 401 });
  if (evento.status === "pendente") return new Response("ok", { status: 200 });

  const db = supabaseServico();
  // Pelo nosso id (referência externa) quando o gateway devolve; senão pelo id do gateway.
  const busca = db.from("pagamentos").select("id, valor_centavos, status").eq("gateway", nome);
  const { data: pg } = evento.pagamentoId
    ? await busca.eq("id", evento.pagamentoId).maybeSingle()
    : await busca.eq("gateway_id", evento.gatewayId).maybeSingle();
  if (!pg) return new Response("ok", { status: 200 });

  if (evento.status === "pago") {
    if (evento.valorCentavos != null && evento.valorCentavos < pg.valor_centavos) {
      console.error(`Pagamento ${pg.id}: valor pago (${evento.valorCentavos}) menor que o cobrado (${pg.valor_centavos}).`);
      return new Response("valor divergente", { status: 200 });
    }
    // Pago com cartão (ou outro id no gateway): registra o meio e o id que de fato pagou.
    if (pg.status === "pendente") {
      await db.from("pagamentos").update({ gateway_id: evento.gatewayId, ...(evento.metodo ? { metodo: evento.metodo } : {}) }).eq("id", pg.id).eq("status", "pendente");
    }
    await confirmarPagamento(pg.id);
  } else if (evento.status === "estornado") {
    await db.from("pagamentos").update({ status: "estornado" }).eq("id", pg.id).eq("status", "pago");
  } else if (evento.gatewayId) {
    // Recusa/expiração de uma tentativa não derruba a cobrança se o cliente ainda pode tentar de outro jeito
    // (ex.: cartão recusado com o Pix ainda válido). Só marca quando é a mesma tentativa registrada.
    await db.from("pagamentos").update({ status: evento.status }).eq("id", pg.id).eq("status", "pendente").eq("gateway_id", evento.gatewayId);
  }
  return new Response("ok", { status: 200 });
}
