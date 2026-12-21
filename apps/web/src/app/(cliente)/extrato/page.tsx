import Link from "next/link";
import { formatarBRL } from "@nfj/core";
import { empresaAtual } from "@/lib/empresas";
import { listarLancamentos, mesValido } from "@/lib/financeiro";
import { EnviarExtrato, LancamentoManual, LinhaLancamento, DesfazerImportacao } from "./AcoesExtrato";

export const dynamic = "force-dynamic";

function mesVizinho(mes: string, delta: number) {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const d = new Date(a, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
const nomeMes = (mes: string) => { const [a, m] = mes.split("-").map(Number) as [number, number]; return new Date(a, m - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }); };
const dataBR = (d: string) => d.split("-").reverse().join("/");

export default async function Extrato({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const { atual } = await empresaAtual();
  if (!atual) return null;
  const mes = mesValido((await searchParams).mes);
  const { lancamentos, importacoes } = await listarLancamentos(atual.id, mes);
  const entradas = lancamentos.filter((l) => l.valor_centavos > 0).reduce((s, l) => s + l.valor_centavos, 0);
  const saidas = lancamentos.filter((l) => l.valor_centavos < 0).reduce((s, l) => s - l.valor_centavos, 0);

  return (
    <>
      <h1>Extrato bancário</h1>
      <p className="suave">Envie o extrato da conta da empresa e veja quanto entrou, quanto saiu e o resultado do mês na aba Balanço. Funciona mesmo para quem não emite nota.</p>
      <EnviarExtrato />
      <LancamentoManual />

      <div className="cartao">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".5rem" }}>
          <Link href={`/extrato?mes=${mesVizinho(mes, -1)}`} className="botao botao-secundario" aria-label="Mês anterior">‹</Link>
          <h3 style={{ margin: 0, textTransform: "capitalize" }}>{nomeMes(mes)}</h3>
          <Link href={`/extrato?mes=${mesVizinho(mes, 1)}`} className="botao botao-secundario" aria-label="Próximo mês">›</Link>
        </div>
        <div className="grade" style={{ marginTop: "1rem" }}>
          <div><div className="suave">Entrou</div><strong>{formatarBRL(entradas)}</strong></div>
          <div><div className="suave">Saiu</div><strong>{formatarBRL(saidas)}</strong></div>
          <div><div className="suave">Resultado</div><strong className={entradas - saidas < 0 ? "erro" : "ok"}>{formatarBRL(entradas - saidas)}</strong></div>
        </div>
        {lancamentos.length === 0 ? <p className="suave" style={{ marginTop: "1rem" }}>Nenhuma movimentação neste mês.</p> : (
          <div style={{ overflowX: "auto", marginTop: "1rem" }}>
            <table>
              <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th style={{ textAlign: "right" }}>Valor</th><th /></tr></thead>
              <tbody>{lancamentos.map((l) => <LinhaLancamento key={l.id} l={{ ...l, dataBR: dataBR(l.data), valorBR: formatarBRL(l.valor_centavos) }} />)}</tbody>
            </table>
          </div>
        )}
      </div>

      {importacoes.length > 0 && (
        <div className="cartao">
          <h3>Arquivos enviados</h3>
          <table><tbody>{importacoes.map((i) => (
            <tr key={i.id}>
              <td>{i.nome_arquivo}<div className="suave" style={{ fontSize: ".8rem" }}>{i.banco ? `${i.banco} · ` : ""}{i.periodo_inicio && i.periodo_fim ? `${dataBR(i.periodo_inicio)} a ${dataBR(i.periodo_fim)} · ` : ""}{i.quantidade} movimentações</div></td>
              <td style={{ textAlign: "right" }}><DesfazerImportacao id={i.id} /></td>
            </tr>
          ))}</tbody></table>
        </div>
      )}
    </>
  );
}
