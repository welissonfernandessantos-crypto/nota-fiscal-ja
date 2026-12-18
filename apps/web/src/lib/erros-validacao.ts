import { z } from "zod";

// Mensagens padrão de validação em português para toda a API.
z.config(z.locales.pt());

/** Nomes dos campos como aparecem na tela, para o erro apontar o campo certo. */
const NOMES_CAMPOS: Record<string, string> = {
  nome_produto: "Nome do produto",
  empresa_razao_social: "Razão social",
  empresa_cnpj: "CNPJ",
  suporte_email: "E-mail de suporte",
  suporte_whatsapp: "WhatsApp de suporte",
  logotipo_url: "Endereço do logotipo",
  chave_pix_recebimento: "Chave Pix",
  ia_limite_mensal_usd: "Limite mensal da IA",
  "segredos.anthropic_api_key": "Chave da Anthropic",
  "segredos.gateway_api_key": "Chave do gateway de pagamento",
};

interface Problema {
  path?: PropertyKey[];
  message?: string;
}

/** Transforma os problemas de validação numa frase clara para o usuário. */
export function mensagemValidacao(issues: Problema[]): string {
  const partes = issues.map((i) => {
    const caminho = (i.path ?? []).map(String).join(".");
    const nome = NOMES_CAMPOS[caminho] ?? caminho;
    return nome ? `${nome}: ${i.message ?? "valor inválido"}` : (i.message ?? "valor inválido");
  });
  return `Confira ${partes.length > 1 ? "estes campos" : "este campo"}. ${partes.join(". ")}.`;
}
