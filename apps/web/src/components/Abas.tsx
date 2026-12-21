"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS = [
  { href: "/inicio", rotulo: "Início", icone: "⌂" },
  { href: "/emitir", rotulo: "Emitir", icone: "✎" },
  { href: "/notas", rotulo: "Notas", icone: "▤" },
  { href: "/extrato", rotulo: "Extrato", icone: "⇅" },
  { href: "/balanco", rotulo: "Balanço", icone: "▦" },
  { href: "/conta", rotulo: "Conta", icone: "◉" },
];

export function Abas() {
  const atual = usePathname();
  return (
    <nav className="abas" aria-label="Navegação principal">
      {ABAS.map((a) => (
        <Link key={a.href} href={a.href} aria-current={atual.startsWith(a.href) ? "page" : undefined}>
          <span aria-hidden style={{ fontSize: "1.2rem" }}>{a.icone}</span>
          {a.rotulo}
        </Link>
      ))}
    </nav>
  );
}
