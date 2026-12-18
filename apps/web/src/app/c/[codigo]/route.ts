import { cookies } from "next/headers";
import { lerConfiguracao } from "@/lib/configuracao";
import { supabaseServico } from "@/lib/supabase/servidor";

/**
 * Link inteligente de convite: no Android abre a Play Store, no iPhone a App Store,
 * no computador a página de downloads. Marca o convite como "link aberto".
 */
export async function GET(req: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const db = supabaseServico();
  await db.from("convites").update({ status: "link_aberto", atualizado_em: new Date().toISOString() }).eq("codigo", codigo).eq("status", "enviado");
  (await cookies()).set("nfj_convite", codigo, { maxAge: 60 * 60 * 24 * 30, httpOnly: true, sameSite: "lax", path: "/" });
  const ua = req.headers.get("user-agent") ?? "";
  const cfg = await lerConfiguracao();
  const base = new URL(req.url);
  const destino = /android/i.test(ua) && cfg.links_lojas.android
    ? cfg.links_lojas.android
    : /iphone|ipad|ipod/i.test(ua) && cfg.links_lojas.ios
      ? cfg.links_lojas.ios
      : new URL(`/baixar?c=${encodeURIComponent(codigo)}`, base).toString();
  return Response.redirect(destino, 302);
}
