import { Logo } from "@/components/Logo";
import { BotoesLogin } from "./BotoesLogin";

export default async function Entrar({ searchParams }: { searchParams: Promise<{ proximo?: string }> }) {
  const { proximo } = await searchParams;
  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: "4rem", textAlign: "center" }}>
      <Logo tamanho={72} />
      <h1 style={{ marginTop: "1rem" }}>Entrar</h1>
      <p className="suave">Use sua conta Google ou Apple. Sem senha para decorar.</p>
      <BotoesLogin proximo={proximo ?? null} />
      <p className="suave" style={{ fontSize: ".8rem", marginTop: "2rem" }}>
        Ao entrar, você aceita os <a href="/termos">termos de uso</a> e a <a href="/privacidade">política de privacidade</a>.
      </p>
    </main>
  );
}
