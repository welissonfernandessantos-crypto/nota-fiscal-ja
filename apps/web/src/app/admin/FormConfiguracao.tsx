"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { TEXTO_CONVITE_PADRAO } from "@nfj/core";

export interface ValoresConfiguracao {
  nome_produto: string;
  empresa_razao_social: string | null;
  empresa_cnpj: string | null;
  suporte_email: string | null;
  suporte_whatsapp: string | null;
  chave_pix_recebimento: string | null;
  gateway_pagamento: string;
  ambiente_emissao: string;
  ia_modelo: string;
  ia_limite_mensal_usd: number;
  links_lojas: { android?: string; ios?: string };
  textos_convite: { whatsapp?: string };
  termos_uso: string | null;
  politica_privacidade: string | null;
  segredosCadastrados: { nome: string }[];
}

/**
 * Configuração da plataforma. No primeiro acesso, é o assistente que o administrador preenche
 * antes de abrir para clientes; depois, a mesma tela fica em Configurações.
 */
export function FormConfiguracao({ inicial, primeiroAcesso }: { inicial: ValoresConfiguracao; primeiroAcesso: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(inicial);
  const [segredos, setSegredos] = useState({ anthropic_api_key: "", gateway_api_key: "", gateway_webhook_token: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [origem, setOrigem] = useState(process.env.NEXT_PUBLIC_SITE_URL ?? "");
  useEffect(() => { if (!origem) setOrigem(window.location.origin); }, [origem]);
  const tem = (n: string) => v.segredosCadastrados.some((s) => s.nome === n);
  const campo = (k: keyof ValoresConfiguracao) => ({ value: (v[k] as string) ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value }) });

  async function salvar() {
    setErro(null); setMsg(null);
    const limpar = (s: string | null) => (s?.trim() ? s.trim() : undefined);
    const corpo = {
      nome_produto: v.nome_produto,
      empresa_razao_social: limpar(v.empresa_razao_social),
      empresa_cnpj: limpar(v.empresa_cnpj),
      suporte_email: limpar(v.suporte_email),
      suporte_whatsapp: limpar(v.suporte_whatsapp),
      chave_pix_recebimento: limpar(v.chave_pix_recebimento),
      gateway_pagamento: v.gateway_pagamento,
      ambiente_emissao: v.ambiente_emissao,
      ia_modelo: v.ia_modelo,
      ia_limite_mensal_usd: Number(v.ia_limite_mensal_usd) || 0,
      links_lojas: v.links_lojas,
      textos_convite: v.textos_convite,
      termos_uso: limpar(v.termos_uso),
      politica_privacidade: limpar(v.politica_privacidade),
      segredos: Object.fromEntries(Object.entries(segredos).filter(([, s]) => s)),
      ...(primeiroAcesso ? { primeiro_acesso_concluido: true } : {}),
    };
    const r = await fetch("/api/admin/configuracao", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json();
    if (!r.ok) return setErro(j.erro);
    setMsg("Salvo.");
    if (primeiroAcesso) router.push("/admin");
    else router.refresh();
  }

  return (
    <div>
      <div className="cartao">
        <h3>1. Sua empresa (dona da plataforma)</h3>
        <p className="suave">Aparece nos recibos, e-mails e termos de uso.</p>
        <div className="campo"><label>Nome do produto</label><input {...campo("nome_produto")} /></div>
        <div className="campo"><label>Razão social</label><input {...campo("empresa_razao_social")} /></div>
        <div className="campo"><label>CNPJ</label><input {...campo("empresa_cnpj")} /></div>
        <div className="campo"><label>E-mail de suporte</label><input type="email" {...campo("suporte_email")} /></div>
        <div className="campo"><label>WhatsApp de suporte</label><input {...campo("suporte_whatsapp")} /></div>
      </div>
      <div className="cartao">
        <h3>2. Recebimento</h3>
        <div className="campo"><label>Gateway de pagamento</label>
          <select {...campo("gateway_pagamento")}>
            <option value="simulado">Simulado (testes, sem dinheiro real)</option>
            <option value="asaas" disabled>Asaas (em breve)</option>
            <option value="mercadopago">Mercado Pago (Pix e cartão)</option>
            <option value="pagarme" disabled>Pagar.me (em breve)</option>
          </select>
        </div>
        <div className="campo"><label>{v.gateway_pagamento === "mercadopago" ? "Access Token do Mercado Pago" : "Chave de API do gateway"} {tem("gateway_api_key") && <span className="selo selo-ok">cadastrada</span>}</label><input type="password" autoComplete="off" value={segredos.gateway_api_key} onChange={(e) => setSegredos({ ...segredos, gateway_api_key: e.target.value })} placeholder={tem("gateway_api_key") ? "deixe em branco para manter" : v.gateway_pagamento === "mercadopago" ? "APP_USR-... (use primeiro o de teste)" : ""} /></div>
        {v.gateway_pagamento === "mercadopago" && (
          <>
            <div className="campo"><label>Assinatura secreta do webhook {tem("gateway_webhook_token") && <span className="selo selo-ok">cadastrada</span>}</label><input type="password" autoComplete="off" value={segredos.gateway_webhook_token} onChange={(e) => setSegredos({ ...segredos, gateway_webhook_token: e.target.value })} placeholder={tem("gateway_webhook_token") ? "deixe em branco para manter" : "copie de Suas integrações > Webhooks"} /></div>
            <p className="suave" style={{ fontSize: ".85rem" }}>
              No Mercado Pago, em Suas integrações &gt; sua aplicação &gt; Webhooks, cole este endereço e marque o evento &quot;Order (Mercado Pago)&quot;:<br />
              <code style={{ wordBreak: "break-all" }}>{origem}/api/pagamentos/webhook/mercadopago</code>
            </p>
          </>
        )}
        <div className="campo"><label>Chave Pix de recebimento</label><input {...campo("chave_pix_recebimento")} /></div>
      </div>
      <div className="cartao">
        <h3>3. Emissão</h3>
        <div className="campo"><label>Ambiente do Sistema Nacional NFS-e</label>
          <select {...campo("ambiente_emissao")}>
            <option value="homologacao">Produção restrita (testes, notas sem valor)</option>
            <option value="producao">Produção (notas reais)</option>
          </select>
        </div>
        <p className="suave" style={{ fontSize: ".85rem" }}>Cada nota é assinada com o certificado do próprio cliente; não há intermediário.</p>
      </div>
      <div className="cartao">
        <h3>4. Inteligência artificial</h3>
        <div className="campo"><label>Chave de API da Anthropic {tem("anthropic_api_key") && <span className="selo selo-ok">cadastrada</span>}</label><input type="password" autoComplete="off" value={segredos.anthropic_api_key} onChange={(e) => setSegredos({ ...segredos, anthropic_api_key: e.target.value })} placeholder={tem("anthropic_api_key") ? "deixe em branco para manter" : "sk-ant-..."} /></div>
        <div className="campo"><label>Modelo</label>
          <select {...campo("ia_modelo")}>
            <option value="claude-haiku-5-5">Claude Haiku 5.5 (mais barato, padrão)</option>
            <option value="claude-sonnet-5-5">Claude Sonnet 5.5</option>
            <option value="claude-opus-5-5">Claude Opus 5.5 (mais capaz)</option>
          </select>
        </div>
        <div className="campo"><label>Limite de gasto mensal (US$, 0 = sem limite)</label><input type="number" min={0} step="1" value={v.ia_limite_mensal_usd} onChange={(e) => setV({ ...v, ia_limite_mensal_usd: Number(e.target.value) })} /></div>
      </div>
      <div className="cartao">
        <h3>5. Lojas e convites</h3>
        <div className="campo"><label>Link da Google Play</label><input value={v.links_lojas.android ?? ""} onChange={(e) => setV({ ...v, links_lojas: { ...v.links_lojas, android: e.target.value } })} /></div>
        <div className="campo"><label>Link da App Store</label><input value={v.links_lojas.ios ?? ""} onChange={(e) => setV({ ...v, links_lojas: { ...v.links_lojas, ios: e.target.value } })} /></div>
        <div className="campo"><label>Mensagem do convite (WhatsApp e e-mail). Deixe vazio para usar a mensagem padrão. {"{nome}"} vira o nome do convidado e {"{link}"} o link; o link sempre vai junto.</label><textarea rows={3} placeholder={TEXTO_CONVITE_PADRAO} value={v.textos_convite.whatsapp ?? ""} onChange={(e) => setV({ ...v, textos_convite: { ...v.textos_convite, whatsapp: e.target.value } })} /></div>
      </div>
      <div className="cartao">
        <h3>6. Textos legais</h3>
        <div className="campo"><label>Termos de uso</label><textarea rows={6} {...campo("termos_uso")} /></div>
        <div className="campo"><label>Política de privacidade</label><textarea rows={6} {...campo("politica_privacidade")} /></div>
      </div>
      {erro && <p className="erro">{erro}</p>}
      {msg && <p className="ok">{msg}</p>}
      <button className="botao botao-principal" onClick={salvar}>{primeiroAcesso ? "Concluir e abrir a plataforma" : "Salvar"}</button>
    </div>
  );
}
