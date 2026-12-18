import { cnpjValido, somenteDigitos, type Endereco } from "@nfj/core";

export interface DadosCnpj {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string | null;
  cnaePrincipal: string | null;
  descricaoCnae: string | null;
  naturezaJuridica: string | null;
  optanteSimples: boolean | null;
  optanteMei: boolean | null;
  email: string | null;
  telefone: string | null;
  endereco: Endereco | null;
  situacao: string | null;
}

/** Busca dados públicos do CNPJ (base aberta da Receita, via BrasilAPI). */
export async function consultarCnpj(valor: string): Promise<DadosCnpj | null> {
  const cnpj = somenteDigitos(valor);
  if (!cnpjValido(cnpj)) return null;
  // Se a base pública estiver fora do ar, o cadastro segue e o cliente preenche o que faltar.
  const r = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r?.ok) return null;
  const d = await r.json();
  return {
    cnpj,
    razaoSocial: d.razao_social,
    nomeFantasia: d.nome_fantasia || null,
    cnaePrincipal: d.cnae_fiscal ? String(d.cnae_fiscal) : null,
    descricaoCnae: d.cnae_fiscal_descricao ?? null,
    naturezaJuridica: d.natureza_juridica ?? null,
    optanteSimples: d.opcao_pelo_simples ?? null,
    optanteMei: d.opcao_pelo_mei ?? null,
    email: d.email ? String(d.email).toLowerCase() : null,
    telefone: d.ddd_telefone_1 || null,
    situacao: d.descricao_situacao_cadastral ?? null,
    endereco: d.codigo_municipio_ibge
      ? {
          cep: somenteDigitos(String(d.cep ?? "")),
          logradouro: [d.descricao_tipo_de_logradouro, d.logradouro].filter(Boolean).join(" "),
          numero: d.numero || "S/N",
          complemento: d.complemento || undefined,
          bairro: d.bairro ?? "",
          codigoMunicipio: String(d.codigo_municipio_ibge),
          municipio: d.municipio ?? "",
          uf: d.uf ?? "",
        }
      : null,
  };
}
