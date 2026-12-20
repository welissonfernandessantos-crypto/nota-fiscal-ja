import { redirect } from "next/navigation";

/** Relatórios virou parte da aba Balanço (faturamento, entradas, saídas e maiores clientes). */
export default function Relatorios() {
  redirect("/balanco?meses=12");
}
