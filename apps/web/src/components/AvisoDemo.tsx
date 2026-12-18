/** Faixa fixa que deixa claro que nada ali tem valor fiscal. */
export function AvisoDemo() {
  if (process.env.NEXT_PUBLIC_MODO_DEMO !== "1") return null;
  return (
    <div role="status" style={{ background: "var(--dourado)", color: "var(--azul-escuro)", textAlign: "center", padding: ".4rem", fontSize: ".85rem", fontWeight: 600 }}>
      Modo demonstração: notas e pagamentos simulados, sem valor fiscal.
    </div>
  );
}
