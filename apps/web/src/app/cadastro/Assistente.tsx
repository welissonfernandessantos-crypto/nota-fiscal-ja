"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ETAPAS_CADASTRO, ETAPAS_CADASTRO_SEM_CNPJ, formatarBRL, formatarCnpj, progressoCadastro, type EtapaCadastro } from "@nfj/core";
import type { EmpresaLinha } from "@/lib/empresas";

const TITULOS: Record<EtapaCadastro, string> = {
  cnpj: "Sua empresa",
  regime_aliquotas: "Impostos",
  email_avisos: "E-mail de avisos",
  telefone: "Telefone ou WhatsApp",
  certificado: "Certificado digital (opcional agora)",
  dados_fiscais: "Dados fiscais",
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const j = await r.json();
  if (!r.ok) throw new Error(j.erro ?? "Algo deu errado.");
  return j as T;
}

export function Assistente({ empresaInicial, emailLogin }: { empresaInicial: EmpresaLinha | null; emailLogin: string | null }) {
  const router = useRouter();
  const [empresa, setEmpresa] = useState<EmpresaLinha | null>(empresaInicial);
  const [sugestaoEmail, setSugestaoEmail] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const listaEtapas: readonly EtapaCadastro[] = empresa?.sem_cnpj ? ETAPAS_CADASTRO_SEM_CNPJ : ETAPAS_CADASTRO;
  const pendentes = listaEtapas.filter((e) => !empresa?.etapas_concluidas.includes(e) && !empresa?.etapas_puladas.includes(e));
  const etapa: EtapaCadastro | null = !empresa ? "cnpj" : pendentes[0] ?? null;
  const progresso = empresa ? progressoCadastro({ etapasConcluidas: empresa.etapas_concluidas as EtapaCadastro[], semCnpj: empresa.sem_cnpj }) : 0;

  async function executar(fn: () => Promise<void>) {
    setErro(null);
    setOcupado(true);
    try { await fn(); } catch (e) { setErro((e as Error).message); } finally { setOcupado(false); }
  }
  const atualizar = (corpo: Record<string, unknown>) => executar(async () => {
    setEmpresa(await api<EmpresaLinha>(`/api/empresas/${empresa!.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }));
  });
  const pular = () => etapa && atualizar({ pular: etapa });

  if (!etapa) {
    return (
      <div className="cartao" style={{ marginTop: "2rem", textAlign: "center" }}>
        <h1>Tudo pronto!</h1>
        <p className="suave">{empresa?.sem_cnpj ? "Envie o extrato da sua conta e veja quanto entrou, quanto saiu e quanto sobrou no mês." : progresso < 100 ? `Seu cadastro está ${progresso}% completo. O que ficou para depois eu peço na hora de emitir.` : "Cadastro completo."}</p>
        {empresa?.sem_cnpj
          ? <button className="botao botao-principal" onClick={() => router.push("/extrato")}>Enviar meu extrato bancário</button>
          : <button className="botao botao-principal" onClick={() => router.push("/emitir")}>Emitir minha primeira nota</button>}
      </div>
    );
  }

  return (
    <div style={{ marginTop: "1.5rem" }}>
      <div className="barra-progresso"><div style={{ width: `${progresso}%` }} /></div>
      <p className="suave" style={{ fontSize: ".85rem" }}>Cadastro {progresso}% · etapa {listaEtapas.indexOf(etapa) + 1} de {listaEtapas.length}</p>
      <div className="cartao">
        <h2>{TITULOS[etapa]}</h2>
        {etapa === "cnpj" && <EtapaCnpj ocupado={ocupado} onEnviar={(corpo) => executar(async () => {
          const r = await api<{ empresa: EmpresaLinha; sugestoes: { emailAvisos: string | null } }>("/api/empresas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
          setEmpresa(r.empresa);
          setSugestaoEmail(r.sugestoes.emailAvisos);
        })} />}
        {etapa === "regime_aliquotas" && empresa && <EtapaImpostos empresa={empresa} ocupado={ocupado} onSalvar={atualizar} onErro={setErro} />}
        {etapa === "email_avisos" && empresa && <EtapaEmail sugestao={sugestaoEmail} emailLogin={emailLogin} ocupado={ocupado} onSalvar={(email) => atualizar({ email_avisos: email, concluir: "email_avisos" })} />}
        {etapa === "telefone" && <EtapaTexto rotulo="Telefone ou WhatsApp (opcional)" inicial={empresa?.telefone ?? ""} tipo="tel" ocupado={ocupado} onSalvar={(v) => atualizar({ telefone: v, concluir: "telefone" })} />}
        {etapa === "certificado" && empresa && <EtapaCertificado empresaId={empresa.id} ocupado={ocupado} executar={executar} onConcluido={() => setEmpresa({ ...empresa, etapas_concluidas: [...empresa.etapas_concluidas, "certificado"] })} />}
        {etapa === "dados_fiscais" && empresa && <EtapaFiscal empresa={empresa} ocupado={ocupado} onSalvar={atualizar} />}
        {erro && <p className="erro">{erro}</p>}
        {etapa !== "cnpj" && <button className="botao" style={{ background: "none", color: "var(--texto-suave)" }} onClick={pular} disabled={ocupado}>Fazer depois</button>}
      </div>
    </div>
  );
}

function EtapaCnpj({ ocupado, onEnviar }: { ocupado: boolean; onEnviar: (corpo: { cnpj: string } | { cpf: string; nome: string; atividade?: string }) => void }) {
  const [cnpj, setCnpj] = useState("");
  const [semCnpj, setSemCnpj] = useState(false);
  const [cpf, setCpf] = useState("");
  const [nome, setNome] = useState("");
  const [atividade, setAtividade] = useState("");
  if (semCnpj) return (
    <form onSubmit={(e) => { e.preventDefault(); onEnviar({ cpf, nome, atividade: atividade || undefined }); }}>
      <p className="suave">Sem problema. Com o CPF você já usa o extrato bancário e o balanço para acompanhar quanto entra e quanto sai. Para emitir nota fiscal é preciso ter CNPJ, e a gente pode te ajudar a abrir.</p>
      <div className="campo"><label htmlFor="cpf">CPF</label><input id="cpf" inputMode="numeric" value={cpf} onChange={(e) => setCpf(e.target.value)} placeholder="000.000.000-00" /></div>
      <div className="campo"><label htmlFor="nome">Seu nome</label><input id="nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" /></div>
      <div className="campo"><label htmlFor="atividade">O que você faz? (opcional)</label><input id="atividade" value={atividade} onChange={(e) => setAtividade(e.target.value)} placeholder="Ex.: manicure, eletricista, aulas particulares" /></div>
      <button className="botao botao-principal" disabled={ocupado || cpf.replace(/\D/g, "").length !== 11 || nome.trim().length < 2}>{ocupado ? "Salvando…" : "Continuar"}</button>
      <p><button type="button" className="botao" style={{ background: "none", color: "var(--azul)", padding: 0 }} onClick={() => setSemCnpj(false)}>Tenho CNPJ</button></p>
    </form>
  );
  return (
    <form onSubmit={(e) => { e.preventDefault(); onEnviar({ cnpj }); }}>
      <p className="suave">Só o número. Eu busco o resto na base pública da Receita para você conferir.</p>
      <div className="campo"><label htmlFor="cnpj">CNPJ</label><input id="cnpj" inputMode="numeric" value={cnpj} onChange={(e) => setCnpj(e.target.value)} placeholder="00.000.000/0000-00" /></div>
      <button className="botao botao-principal" disabled={ocupado || cnpj.replace(/\D/g, "").length !== 14}>{ocupado ? "Buscando…" : "Continuar"}</button>
      <p><button type="button" className="botao" style={{ background: "none", color: "var(--azul)", padding: 0 }} onClick={() => setSemCnpj(true)}>Não tenho CNPJ (sou autônomo)</button></p>
    </form>
  );
}

function EtapaImpostos({ empresa, ocupado, onSalvar, onErro }: { empresa: EmpresaLinha; ocupado: boolean; onSalvar: (c: Record<string, unknown>) => void; onErro: (e: string) => void }) {
  const [regime, setRegime] = useState(empresa.regime ?? "simples");
  const [faturamento, setFaturamento] = useState("");
  const [anexo, setAnexo] = useState(empresa.anexo_simples ?? "III");
  const [codigo, setCodigo] = useState(empresa.codigo_servico_padrao ?? "");
  const [sugestao, setSugestao] = useState<{ aliquota: number | null; explicacao: string } | null>(null);
  const [aliquota, setAliquota] = useState("");
  const [contador, setContador] = useState(false);

  async function sugerir() {
    const fat = Math.round(Number(faturamento.replace(/\./g, "").replace(",", ".")) * 100) || 0;
    await fetch(`/api/empresas/${empresa.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ regime, ...(codigo ? { codigo_servico_padrao: codigo } : {}) }) });
    const r = await fetch(`/api/empresas/${empresa.id}/aliquota?faturamento12m=${fat}&anexo=${anexo}`);
    const j = await r.json();
    if (!r.ok) return onErro(j.erro);
    setSugestao(j);
    setAliquota(j.aliquota != null ? String(j.aliquota).replace(".", ",") : "");
  }

  return (
    <div>
      <p className="suave">Encontrei: <strong>{formatarCnpj(empresa.cnpj)}</strong> · {empresa.razao_social}{empresa.endereco?.municipio ? ` · ${empresa.endereco.municipio}/${empresa.endereco.uf}` : ""}</p>
      <div className="campo"><label>Regime tributário</label>
        <select value={regime} onChange={(e) => setRegime(e.target.value as typeof regime)}>
          <option value="mei">MEI</option><option value="simples">Simples Nacional</option><option value="presumido">Lucro Presumido</option><option value="real">Lucro Real</option>
        </select>
      </div>
      {regime === "simples" && (
        <>
          <div className="campo"><label>Quanto a empresa faturou nos últimos 12 meses? (R$)</label><input inputMode="decimal" value={faturamento} onChange={(e) => setFaturamento(e.target.value)} placeholder="Ex.: 150.000,00" /></div>
          <div className="campo"><label>Anexo do Simples (se não souber, deixe o III)</label>
            <select value={anexo} onChange={(e) => setAnexo(e.target.value as typeof anexo)}><option value="III">Anexo III</option><option value="IV">Anexo IV</option><option value="V">Anexo V</option></select>
          </div>
        </>
      )}
      <div className="campo"><label>Código do serviço que você mais presta (6 dígitos, opcional)</label><input inputMode="numeric" value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Ex.: 170101" /></div>
      {!sugestao ? (
        <button className="botao botao-escuro" disabled={ocupado} onClick={sugerir}>Calcular minha alíquota</button>
      ) : (
        <>
          <p>{sugestao.explicacao}</p>
          <div className="campo"><label>Alíquota de ISS (%) — confirme ou corrija</label><input inputMode="decimal" value={aliquota} onChange={(e) => setAliquota(e.target.value)} /></div>
          <label style={{ display: "flex", gap: ".5rem", marginBottom: ".9rem" }}><input type="checkbox" checked={contador} onChange={(e) => setContador(e.target.checked)} /> Conferido pelo meu contador</label>
          <button className="botao botao-principal" disabled={ocupado || (regime !== "mei" && !aliquota)} onClick={() => onSalvar({
            regime,
            ...(regime === "simples" ? { anexo_simples: anexo } : {}),
            aliquota_iss: regime === "mei" ? 0 : Number(aliquota.replace(",", ".")),
            aliquota_status: contador ? "conferida_contador" : "confirmada",
            concluir: "regime_aliquotas",
          })}>Confirmar</button>
        </>
      )}
    </div>
  );
}

function EtapaEmail({ sugestao, emailLogin, ocupado, onSalvar }: { sugestao: string | null; emailLogin: string | null; ocupado: boolean; onSalvar: (e: string) => void }) {
  const [email, setEmail] = useState(sugestao ?? "");
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSalvar(email); }}>
      <p className="suave">É para onde vão as confirmações de nota, recibos e alertas. Pode ser diferente do e-mail que você usa para entrar.</p>
      <div className="campo"><label>E-mail da empresa</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
      <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
        <button className="botao botao-principal" disabled={ocupado || !email}>Salvar</button>
        {emailLogin && <button type="button" className="botao botao-secundario" onClick={() => onSalvar(emailLogin)} disabled={ocupado}>Usar o mesmo do login ({emailLogin})</button>}
      </div>
    </form>
  );
}

function EtapaTexto({ rotulo, inicial, tipo, ocupado, onSalvar }: { rotulo: string; inicial: string; tipo: string; ocupado: boolean; onSalvar: (v: string) => void }) {
  const [v, setV] = useState(inicial);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSalvar(v); }}>
      <div className="campo"><label>{rotulo}</label><input type={tipo} value={v} onChange={(e) => setV(e.target.value)} /></div>
      <button className="botao botao-principal" disabled={ocupado || !v}>Salvar</button>
    </form>
  );
}

function EtapaCertificado({ empresaId, ocupado, executar, onConcluido }: { empresaId: string; ocupado: boolean; executar: (fn: () => Promise<void>) => void; onConcluido: () => void }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [senha, setSenha] = useState("");
  const [ok, setOk] = useState<string | null>(null);
  return (
    <form onSubmit={(e) => { e.preventDefault(); executar(async () => {
      const fd = new FormData(); fd.append("arquivo", arquivo!); fd.append("senha", senha);
      const r = await api<{ titular: string; validoAte: string }>(`/api/empresas/${empresaId}/certificado`, { method: "POST", body: fd });
      setOk(`Certificado de ${r.titular}, válido até ${new Date(r.validoAte).toLocaleDateString("pt-BR")}.`);
      setTimeout(onConcluido, 1500);
    }); }}>
      {process.env.NEXT_PUBLIC_MODO_DEMO === "1" && <p className="selo selo-alerta" style={{ display: "block", padding: ".6rem", borderRadius: 10 }}>No modo demonstração o certificado não é necessário. Toque em &quot;Fazer depois&quot;.</p>}
      <p>Não precisa ser agora. Você pode entrar e usar o app sem ele; o certificado só é pedido na hora de emitir a primeira nota real, porque o governo exige que cada nota enviada por sistema seja assinada com o certificado da empresa.</p>
      <p className="suave">Se quiser enviar já: o arquivo .pfx (A1) e a senha. Ele é guardado criptografado e só é aberto para assinar suas notas. Você pode apagá-lo quando quiser. Certificado A3 (token ou cartão) não funciona na nuvem.</p>
      <div className="campo"><label>Arquivo do certificado (.pfx ou .p12)</label><input type="file" accept=".pfx,.p12" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></div>
      <div className="campo"><label>Senha do certificado</label><input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="off" /></div>
      <button className="botao botao-principal" disabled={ocupado || !arquivo || !senha}>{ocupado ? "Validando…" : "Enviar certificado"}</button>
      {ok && <p className="ok">{ok}</p>}
    </form>
  );
}

function EtapaFiscal({ empresa, ocupado, onSalvar }: { empresa: EmpresaLinha; ocupado: boolean; onSalvar: (c: Record<string, unknown>) => void }) {
  const [im, setIm] = useState(empresa.inscricao_municipal ?? "");
  const [serie, setSerie] = useState(empresa.serie_dps);
  const [numero, setNumero] = useState(String(empresa.proximo_numero_dps));
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSalvar({ inscricao_municipal: im || undefined, serie_dps: serie, proximo_numero_dps: Number(numero), concluir: "dados_fiscais" }); }}>
      <p className="suave">Se você já emitia notas pelo Emissor Nacional, informe a série e o próximo número para continuar a sequência.</p>
      <div className="campo"><label>Inscrição municipal</label><input value={im} onChange={(e) => setIm(e.target.value)} /></div>
      <div className="campo"><label>Série da DPS</label><input inputMode="numeric" value={serie} onChange={(e) => setSerie(e.target.value.replace(/\D/g, "").slice(0, 5))} /></div>
      <div className="campo"><label>Próximo número</label><input inputMode="numeric" value={numero} onChange={(e) => setNumero(e.target.value.replace(/\D/g, ""))} /></div>
      <button className="botao botao-principal" disabled={ocupado || !serie || !numero}>Salvar</button>
    </form>
  );
}
