"use client";
import { useState } from "react";

/** Botão Convidar: e-mail, WhatsApp ou copiar link inteligente. Usado no app do cliente e no painel. */
export function Convidar() {
  const [meio, setMeio] = useState<"whatsapp" | "email" | "link">("whatsapp");
  const [nome, setNome] = useState("");
  const [contato, setContato] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function criar() {
    setErro(null);
    const corpo = { meio, nome: nome || undefined, ...(meio === "email" ? { email: contato } : meio === "whatsapp" ? { whatsapp: contato } : {}) };
    const r = await fetch("/api/convites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json();
    if (!r.ok) return setErro(j.erro);
    setLink(j.link);
    // No celular, abrir em nova aba depois de esperar a resposta pode ser bloqueado; abre na mesma aba.
    if (j.whatsapp && !window.open(j.whatsapp, "_blank")) window.location.href = j.whatsapp;
    if (meio === "email") window.location.href = `mailto:${contato}?subject=${encodeURIComponent(j.assunto ?? "Convite")}&body=${encodeURIComponent(j.texto)}`;
    if (meio === "link") await navigator.clipboard.writeText(j.link).catch(() => {});
  }

  return (
    <div>
      <div style={{ display: "flex", gap: ".5rem", marginBottom: ".75rem" }}>
        {(["whatsapp", "email", "link"] as const).map((m) => (
          <button key={m} className={`botao ${meio === m ? "botao-escuro" : "botao-secundario"}`} onClick={() => { setMeio(m); setLink(null); }}>
            {m === "whatsapp" ? "WhatsApp" : m === "email" ? "E-mail" : "Copiar link"}
          </button>
        ))}
      </div>
      <div className="campo"><label>Nome (opcional)</label><input value={nome} onChange={(e) => setNome(e.target.value)} /></div>
      {meio !== "link" && <div className="campo"><label>{meio === "email" ? "E-mail" : "WhatsApp com DDD"}</label><input value={contato} onChange={(e) => setContato(e.target.value)} type={meio === "email" ? "email" : "tel"} placeholder={meio === "email" ? "" : "(19) 95152-9853"} /></div>}
      <button className="botao botao-principal" onClick={criar} disabled={meio !== "link" && !contato}>Convidar</button>
      {link && <p className="ok" style={{ wordBreak: "break-all" }}>Link do convite: {link}{meio === "link" ? " (copiado)" : ""}</p>}
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}
