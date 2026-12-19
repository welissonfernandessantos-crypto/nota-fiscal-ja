import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { usuarioAtual } from "@/lib/sessao";
import { StatusPagamento } from "./StatusPagamento";

export const dynamic = "force-dynamic";

/** Volta do checkout de cartão do gateway: mostra se o pagamento foi aprovado e o que aconteceu depois. */
export default async function Pagamento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await usuarioAtual();
  if (!u) redirect(`/entrar?proximo=${encodeURIComponent(`/pagamento/${id}`)}`);
  return (
    <main className="container" style={{ maxWidth: 520, paddingTop: "2.5rem", paddingBottom: "3rem" }}>
      <Link href="/inicio" className="marca" style={{ color: "var(--azul)" }}><Logo tamanho={40} /></Link>
      <StatusPagamento pagamentoId={id} />
    </main>
  );
}
