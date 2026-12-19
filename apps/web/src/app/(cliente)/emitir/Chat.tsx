"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AguardarPagamento, type SituacaoPagamento } from "@/components/AguardarPagamento";
import { formatarBRL, formatarCnpj, formatarCpf, type CalculoNota, type CampoFaltante, type RascunhoNota } from "@nfj/core";

interface Mensagem { papel: "cliente" | "ia"; texto: string }
type Resultado =
  | { etapa: "emitida"; resultado: { status: "autorizada"; chaveAcesso: string } | { status: "rejeitada"; erros: { codigo: string; descricao: string }[] } | { status: "na_fila"; motivo: string } }
  | { etapa: "pagamento"; pagamento: { id: string; valorCentavos: number; copiaCola: string; qrCodeBase64: string | null; expiraEm: string } }
  | { etapa: "cadastro_incompleto"; faltam: string[] };

const NOMES_ETAPA: Record<string, string> = { regime_aliquotas: "regime e alíquota", certificado: "certificado digital A1", cnpj: "endereço da empresa" };

function doc(d: string) {
  return d.length === 14 ? formatarCnpj(d) : d.length === 11 ? formatarCpf(d) : d;
}

export function Chat({ empresaId, pagamentoSimulado, pagamentoCartao }: { empresaId: string; pagamentoSimulado: boolean; pagamentoCartao: boolean }) {
  const [mensagens, setMensagens] = useState<Mensagem[]>([{ papel: "ia", texto: "Oi! Para quem é a nota e de quanto foi? Pode escrever do seu jeito, por exemplo: \"nota de 3 mil pra Padaria Bom Pão, consultoria de dezembro\"." }]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [conversaId, setConversaId] = useState<string | null>(null);
  const [notaId, setNotaId] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState<RascunhoNota | null>(null);
  const [faltam, setFaltam] = useState<CampoFaltante[]>([]);
  const [calculo, setCalculo] = useState<CalculoNota | null>(null);
  const [rapidas, setRapidas] = useState<string[]>([]);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Em navegadores novos, scrollIntoView devolve uma Promise; o efeito não pode retorná-la.
    fim.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens, resultado]);

  async function enviar(msg: string) {
    if (!msg.trim() || enviando) return;
    setErro(null);
    setEnviando(true);
    setMensagens((m) => [...m, { papel: "cliente", texto: msg }]);
    setTexto("");
    setRapidas([]);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ empresaId, conversaId: conversaId ?? undefined, mensagem: msg }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro);
      setConversaId(j.conversaId);
      setNotaId(j.notaId);
      setRascunho(j.rascunho);
      setFaltam(j.faltam);
      setCalculo(j.calculo);
      setRapidas(j.respostasRapidas ?? []);
      setMensagens((m) => [...m, { papel: "ia", texto: j.resposta }]);
    } catch (e) {
      setErro((e as Error).message || "Não consegui responder agora.");
    } finally {
      setEnviando(false);
    }
  }

  async function emitir() {
    if (!notaId) return;
    setErro(null);
    setEnviando(true);
    try {
      const r = await fetch(`/api/notas/${notaId}/emitir`, { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro);
      setResultado(j);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  // Pix real pago: a nota é emitida no servidor; aqui só mostramos o resultado.
  const pagamentoMudou = useCallback((s: SituacaoPagamento) => {
    if (s.status === "pago" && s.nota?.status === "autorizada" && s.nota.chaveAcesso) {
      setResultado({ etapa: "emitida", resultado: { status: "autorizada", chaveAcesso: s.nota.chaveAcesso } });
    } else if (s.status === "pago") {
      setResultado({ etapa: "emitida", resultado: { status: "na_fila", motivo: "pago" } });
    } else {
      setResultado(null);
      setErro("O pagamento não foi concluído. Toque em Emitir nota para gerar um novo.");
    }
  }, []);

  async function simularPagamento(id: string) {
    setEnviando(true);
    const r = await fetch(`/api/pagamentos/${id}/simular`, { method: "POST" });
    const j = await r.json();
    setEnviando(false);
    if (j.resultado) setResultado({ etapa: "emitida", resultado: j.resultado });
  }

  return (
    <div>
      <div className="chat">
        {mensagens.map((m, i) => (
          <div key={i} className={`balao ${m.papel === "ia" ? "balao-ia" : "balao-cliente"}`}>{m.texto}</div>
        ))}
        {enviando && <div className="balao balao-ia suave">…</div>}
        {rapidas.length > 0 && !enviando && (
          <div className="respostas-rapidas">{rapidas.map((r) => <button key={r} onClick={() => enviar(r)}>{r}</button>)}</div>
        )}

        {rascunho && faltam.length === 0 && !resultado && (
          <div className="cartao resumo">
            <h3>Resumo da nota</h3>
            <dl>
              <dt>Tomador</dt><dd>{rascunho.tomador?.nome} · {doc(rascunho.tomador?.documento ?? "")}</dd>
              <dt>Serviço</dt><dd>{rascunho.descricao} <span className="suave">(código {rascunho.codigoServico})</span></dd>
              <dt>Competência</dt><dd>{rascunho.competencia?.slice(0, 7).split("-").reverse().join("/")}</dd>
              <dt>Valor</dt><dd>{formatarBRL(rascunho.valorCentavos ?? 0)}</dd>
              {calculo && (<><dt>ISS ({calculo.aliquotaIss}%){rascunho.issRetido ? " retido pelo tomador" : ""}</dt><dd>{formatarBRL(calculo.valorIssCentavos)}</dd><dt>Valor líquido</dt><dd>{formatarBRL(calculo.valorLiquidoCentavos)}</dd></>)}
            </dl>
            <p className="suave" style={{ fontSize: ".85rem" }}>Quer mudar algo? É só dizer no chat.</p>
            <button className="botao botao-principal" style={{ width: "100%" }} onClick={emitir} disabled={enviando}>Emitir nota</button>
          </div>
        )}

        {resultado?.etapa === "cadastro_incompleto" && (
          <div className="cartao">
            <h3>Falta pouco</h3>
            <p>Para emitir, complete: {resultado.faltam.map((f) => NOMES_ETAPA[f] ?? f).join(", ")}.</p>
            <Link className="botao botao-principal" href="/cadastro">Completar agora</Link>
          </div>
        )}

        {resultado?.etapa === "pagamento" && (
          <div className="cartao">
            <h3>Pagamento da nota: {formatarBRL(resultado.pagamento.valorCentavos)}</h3>
            <p className="suave">Pague com Pix. Assim que o pagamento cair, a nota é emitida sozinha.</p>
            {resultado.pagamento.qrCodeBase64 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`data:image/png;base64,${resultado.pagamento.qrCodeBase64}`} alt="QR Code do Pix" width={220} height={220} />
            )}
            <div className="campo"><label>Pix copia e cola</label><input readOnly value={resultado.pagamento.copiaCola} onFocus={(e) => e.currentTarget.select()} /></div>
            <button className="botao botao-secundario" onClick={() => navigator.clipboard.writeText(resultado.pagamento.copiaCola)}>Copiar código</button>
            {pagamentoSimulado && <button className="botao botao-escuro" style={{ marginLeft: ".5rem" }} onClick={() => simularPagamento(resultado.pagamento.id)} disabled={enviando}>Simular pagamento (teste)</button>}
            {!pagamentoSimulado && <AguardarPagamento pagamentoId={resultado.pagamento.id} cartao={pagamentoCartao} onMudou={pagamentoMudou} />}
          </div>
        )}

        {resultado?.etapa === "emitida" && resultado.resultado.status === "autorizada" && (
          <NotaEmitida notaId={notaId!} chave={resultado.resultado.chaveAcesso} />
        )}
        {resultado?.etapa === "emitida" && resultado.resultado.status === "rejeitada" && (
          <div className="cartao">
            <h3 className="erro">A prefeitura recusou a nota</h3>
            <ul>{resultado.resultado.erros.map((e, i) => <li key={i}>{e.descricao} <span className="suave">({e.codigo})</span></li>)}</ul>
            <p>Me diga o que corrigir aqui no chat e emita de novo. Você não paga outra vez.</p>
            <button className="botao botao-secundario" onClick={() => setResultado(null)}>Corrigir</button>
          </div>
        )}
        {resultado?.etapa === "emitida" && resultado.resultado.status === "na_fila" && (
          <div className="cartao">{resultado.resultado.motivo === "pago"
            ? <><h3 className="ok">Pagamento confirmado ✓</h3><p>Sua nota está sendo enviada. Acompanhe em <Link href="/notas">Minhas notas</Link>; você também recebe um aviso.</p></>
            : <><h3>Nota na fila</h3><p>O Sistema Nacional está fora do ar agora. Sua nota será enviada assim que ele voltar, e você recebe um aviso.</p></>}</div>
        )}
        <div ref={fim} />
      </div>
      {erro && <p className="erro">{erro}</p>}
      {!resultado || resultado.etapa === "cadastro_incompleto" ? (
        <form className="entrada-chat" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva aqui…" aria-label="Mensagem" disabled={enviando} />
          <button className="botao botao-principal" disabled={enviando || !texto.trim()}>Enviar</button>
        </form>
      ) : null}
    </div>
  );
}

function NotaEmitida({ notaId, chave }: { notaId: string; chave: string }) {
  const [estrelas, setEstrelas] = useState(0);
  const [comentario, setComentario] = useState("");
  const [avaliado, setAvaliado] = useState(false);
  const [pulou, setPulou] = useState(false);
  const [modeloSalvo, setModeloSalvo] = useState(false);

  async function avaliar() {
    await fetch(`/api/notas/${notaId}/avaliacao`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ estrelas, texto: comentario || undefined }) });
    setAvaliado(true);
  }
  async function salvarModelo() {
    const nome = prompt("Nome do modelo (ex.: Consultoria mensal Padaria)");
    if (!nome) return;
    const r = await fetch("/api/modelos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notaId, nome }) });
    if (r.ok) setModeloSalvo(true);
  }

  return (
    <div className="cartao">
      <h3 className="ok">Nota emitida ✓</h3>
      <p className="suave" style={{ wordBreak: "break-all" }}>Chave de acesso: {chave}</p>
      <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
        <a className="botao botao-secundario" href={`/api/notas/${notaId}/xml`}>Baixar XML</a>
        {!modeloSalvo ? <button className="botao botao-secundario" onClick={salvarModelo}>Salvar como modelo</button> : <span className="selo selo-ok">Modelo salvo</span>}
        <Link className="botao botao-principal" href="/emitir" onClick={() => window.location.reload()}>Nova nota</Link>
      </div>
      {!avaliado && !pulou && (
        <div style={{ marginTop: "1rem" }}>
          <p>Como foi emitir esta nota?</p>
          <div className="estrelas">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} className={n <= estrelas ? "ativa" : ""} onClick={() => setEstrelas(n)} aria-label={`${n} estrelas`}>★</button>)}
          </div>
          {estrelas > 0 && (
            <div className="campo">
              <label>{estrelas <= 2 ? "O que deu errado?" : "Quer contar algo? (opcional)"}</label>
              <textarea rows={2} value={comentario} onChange={(e) => setComentario(e.target.value)} />
            </div>
          )}
          <button className="botao botao-principal" disabled={!estrelas} onClick={avaliar}>Enviar</button>
          <button className="botao" style={{ background: "none" }} onClick={() => setPulou(true)}>Pular</button>
        </div>
      )}
      {avaliado && <p className="suave">Obrigado pela avaliação!</p>}
    </div>
  );
}
