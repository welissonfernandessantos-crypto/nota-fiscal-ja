import { z } from "zod";
import type { Centavos } from "./dinheiro";

/**
 * Configuração de preços. Fica no banco (tabela configuracao_precos) e é editada
 * pelo administrador no painel. Nenhum valor aqui é fixo no código: PRECOS_PADRAO
 * é só a sugestão usada para preencher o assistente de primeiro acesso.
 */
export const TaxaAvulsaSchema = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("fixa"), valorCentavos: z.number().int().nonnegative() }),
  z.object({
    tipo: z.literal("percentual"),
    percentual: z.number().min(0).max(100),
    minimoCentavos: z.number().int().nonnegative(),
    maximoCentavos: z.number().int().nonnegative(),
  }),
]);
export type TaxaAvulsa = z.infer<typeof TaxaAvulsaSchema>;

export const PlanoSchema = z.object({
  id: z.string(),
  nome: z.string().min(1),
  precoMensalCentavos: z.number().int().nonnegative(),
  precoAnualCentavos: z.number().int().nonnegative().nullable(),
  notasIncluidas: z.number().int().nonnegative(),
  maxCnpjs: z.number().int().positive(),
  maxMembros: z.number().int().nonnegative(),
  excedenteCentavos: z.number().int().nonnegative(),
  recursos: z.array(z.string()),
  ativo: z.boolean(),
});
export type Plano = z.infer<typeof PlanoSchema>;

export const ConfiguracaoPrecosSchema = z.object({
  taxaAvulsa: TaxaAvulsaSchema,
  notasGratisNovoCliente: z.number().int().nonnegative(),
  indicacao: z.object({
    ativa: z.boolean(),
    notasGratisPorIndicacao: z.number().int().nonnegative(),
    limitePorMes: z.number().int().nonnegative(),
  }),
  planos: z.array(PlanoSchema),
});
export type ConfiguracaoPrecos = z.infer<typeof ConfiguracaoPrecosSchema>;

/** Valores aprovados para o lançamento (18/12/2026). Usados apenas como sugestão inicial no painel. */
export const PRECOS_PADRAO: ConfiguracaoPrecos = {
  taxaAvulsa: { tipo: "fixa", valorCentavos: 490 },
  notasGratisNovoCliente: 3,
  indicacao: { ativa: true, notasGratisPorIndicacao: 5, limitePorMes: 20 },
  planos: [
    { id: "inicial", nome: "Inicial", precoMensalCentavos: 2990, precoAnualCentavos: 29900, notasIncluidas: 15, maxCnpjs: 1, maxMembros: 0, excedenteCentavos: 190, recursos: [], ativo: true },
    { id: "profissional", nome: "Profissional", precoMensalCentavos: 5990, precoAnualCentavos: 59900, notasIncluidas: 60, maxCnpjs: 1, maxMembros: 1, excedenteCentavos: 190, recursos: ["envio_contador"], ativo: true },
    { id: "empresa", nome: "Empresa", precoMensalCentavos: 11990, precoAnualCentavos: 119900, notasIncluidas: 300, maxCnpjs: 3, maxMembros: 5, excedenteCentavos: 190, recursos: ["envio_contador", "equipe"], ativo: true },
  ],
};

export function calcularTaxaAvulsa(taxa: TaxaAvulsa, valorNotaCentavos: Centavos): Centavos {
  if (taxa.tipo === "fixa") return taxa.valorCentavos;
  const bruto = Math.round((valorNotaCentavos * taxa.percentual) / 100);
  const comMinimo = Math.max(bruto, taxa.minimoCentavos);
  return taxa.maximoCentavos > 0 ? Math.min(comMinimo, taxa.maximoCentavos) : comMinimo;
}

export interface SituacaoCliente {
  /** Notas grátis de boas-vindas ainda disponíveis (0 para quem entrou assinando plano). */
  notasGratisRestantes: number;
  /** Notas grátis ganhas por indicação ainda não usadas. */
  creditosIndicacao: number;
  /** Assinatura ativa (em dia ou dentro da tolerância), ou null. */
  assinatura: { plano: Plano; notasUsadasNoCiclo: number } | null;
}

export type Cobranca =
  | { tipo: "gratis_boas_vindas"; valorCentavos: 0 }
  | { tipo: "credito_indicacao"; valorCentavos: 0 }
  | { tipo: "plano"; valorCentavos: 0 }
  | { tipo: "excedente_plano"; valorCentavos: Centavos }
  | { tipo: "avulsa"; valorCentavos: Centavos };

/**
 * Decide quanto cobrar antes de emitir uma nota. Ordem:
 * 1) notas grátis de boas-vindas; 2) saldo do plano; 3) créditos de indicação;
 * 4) excedente do plano; 5) taxa avulsa.
 * Reemissão de nota rejeitada não passa por aqui: reaproveita o pagamento original.
 */
export function decidirCobranca(config: ConfiguracaoPrecos, cliente: SituacaoCliente, valorNotaCentavos: Centavos): Cobranca {
  if (cliente.notasGratisRestantes > 0) return { tipo: "gratis_boas_vindas", valorCentavos: 0 };
  const a = cliente.assinatura;
  if (a && a.notasUsadasNoCiclo < a.plano.notasIncluidas) return { tipo: "plano", valorCentavos: 0 };
  if (cliente.creditosIndicacao > 0) return { tipo: "credito_indicacao", valorCentavos: 0 };
  if (a) return { tipo: "excedente_plano", valorCentavos: a.plano.excedenteCentavos };
  return { tipo: "avulsa", valorCentavos: calcularTaxaAvulsa(config.taxaAvulsa, valorNotaCentavos) };
}

/** Sugere o plano mais barato para o volume do cliente, para a IA mostrar na tela de pagamento. */
export function sugerirPlano(config: ConfiguracaoPrecos, notasPorMes: number, valorMedioNota: Centavos): { plano: Plano | null; custoMensal: Centavos; custoAvulso: Centavos } {
  const custoAvulso = notasPorMes * calcularTaxaAvulsa(config.taxaAvulsa, valorMedioNota);
  let melhor: { plano: Plano | null; custoMensal: Centavos } = { plano: null, custoMensal: custoAvulso };
  for (const p of config.planos.filter((p) => p.ativo)) {
    const excedente = Math.max(0, notasPorMes - p.notasIncluidas) * p.excedenteCentavos;
    const custo = p.precoMensalCentavos + excedente;
    if (custo < melhor.custoMensal) melhor = { plano: p, custoMensal: custo };
  }
  return { ...melhor, custoAvulso };
}
