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
  const db = supabaseServico();
  const { data: pg } = await db.from("pagamentos").select("id").eq("gateway", nome).eq("gateway_id", evento.gatewayId).maybeSingle();
  if (!pg) return new Response("ok", { status: 200 });
  if (evento.status === "pago") await confirmarPagamento(pg.id);
  else await db.from("pagamentos").update({ status: evento.status }).eq("id", pg.id).eq("status", "pendente");
  return new Response("ok", { status: 200 });
}
