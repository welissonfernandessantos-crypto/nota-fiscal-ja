import type { Centavos } from "./dinheiro";

/**
 * Cálculo da alíquota efetiva do Simples Nacional para serviços (LC 123/2006, com redação da LC 155/2016).
 * O resultado é uma SUGESTÃO: o cliente confirma ou corrige, e o administrador pode revisar no painel.
 */
export type AnexoServico = "III" | "IV" | "V";

interface Faixa { ate: number; aliquota: number; deducao: number; partilhaIss: number }

// Valores em reais. partilhaIss = percentual do ISS dentro do DAS na faixa.
const TABELAS: Record<AnexoServico, Faixa[]> = {
  III: [
    { ate: 180_000, aliquota: 6.0, deducao: 0, partilhaIss: 33.5 },
    { ate: 360_000, aliquota: 11.2, deducao: 9_360, partilhaIss: 32.0 },
    { ate: 720_000, aliquota: 13.5, deducao: 17_640, partilhaIss: 32.5 },
    { ate: 1_800_000, aliquota: 16.0, deducao: 35_640, partilhaIss: 32.5 },
    { ate: 3_600_000, aliquota: 21.0, deducao: 125_640, partilhaIss: 33.5 },
    { ate: 4_800_000, aliquota: 33.0, deducao: 648_000, partilhaIss: 0 },
  ],
  IV: [
    { ate: 180_000, aliquota: 4.5, deducao: 0, partilhaIss: 44.5 },
    { ate: 360_000, aliquota: 9.0, deducao: 8_100, partilhaIss: 40.0 },
    { ate: 720_000, aliquota: 10.2, deducao: 12_420, partilhaIss: 40.0 },
    { ate: 1_800_000, aliquota: 14.0, deducao: 39_780, partilhaIss: 40.0 },
    { ate: 3_600_000, aliquota: 22.0, deducao: 183_780, partilhaIss: 40.0 },
    { ate: 4_800_000, aliquota: 33.0, deducao: 828_000, partilhaIss: 0 },
  ],
  V: [
    { ate: 180_000, aliquota: 15.5, deducao: 0, partilhaIss: 14.0 },
    { ate: 360_000, aliquota: 18.0, deducao: 4_500, partilhaIss: 17.0 },
    { ate: 720_000, aliquota: 19.5, deducao: 9_900, partilhaIss: 19.0 },
    { ate: 1_800_000, aliquota: 20.5, deducao: 17_100, partilhaIss: 21.0 },
    { ate: 3_600_000, aliquota: 23.0, deducao: 62_100, partilhaIss: 23.5 },
    { ate: 4_800_000, aliquota: 30.5, deducao: 540_000, partilhaIss: 0 },
  ],
};

export const LIMITE_SIMPLES_CENTAVOS: Centavos = 480_000_000;
export const LIMITE_MEI_CENTAVOS: Centavos = 8_100_000;

/** Fator R = folha 12m / receita 12m. Atividades do Anexo V com fator R >= 28% são tributadas pelo Anexo III. */
export function anexoPorFatorR(anexoOriginal: AnexoServico, folha12mCentavos: Centavos, receita12mCentavos: Centavos): AnexoServico {
  if (anexoOriginal !== "V" || receita12mCentavos <= 0) return anexoOriginal;
  return folha12mCentavos / receita12mCentavos >= 0.28 ? "III" : "V";
}

export interface ResultadoSimples {
  anexo: AnexoServico;
  faixa: number;
  aliquotaNominal: number;
  aliquotaEfetiva: number; // percentual, 4 casas
  aliquotaIss: number | null; // percentual de ISS para informar na nota; null quando o ISS sai do DAS (6ª faixa)
}

export function calcularSimples(anexo: AnexoServico, receitaBruta12mCentavos: Centavos): ResultadoSimples {
  const rbt12 = Math.max(receitaBruta12mCentavos / 100, 0);
  const tabela = TABELAS[anexo];
  const idx = tabela.findIndex((f) => rbt12 <= f.ate);
  const i = idx === -1 ? tabela.length - 1 : idx;
  const f = tabela[i]!;
  // Empresa no início de atividade (RBT12 = 0): usa a alíquota nominal da 1ª faixa.
  const efetiva = rbt12 === 0 ? f.aliquota : ((rbt12 * f.aliquota) / 100 - f.deducao) / rbt12 * 100;
  let iss: number | null = f.partilhaIss > 0 ? (efetiva * f.partilhaIss) / 100 : null;
  if (iss !== null) iss = Math.min(Math.max(iss, 2), 5); // ISS: mínimo 2%, máximo 5% (LC 116 e LC 123 art. 18 §14)
  return {
    anexo,
    faixa: i + 1,
    aliquotaNominal: f.aliquota,
    aliquotaEfetiva: arred(efetiva, 4),
    aliquotaIss: iss === null ? null : arred(iss, 2),
  };
}

function arred(v: number, casas: number): number {
  const m = 10 ** casas;
  return Math.round(v * m) / m;
}

export function percentualDoLimite(regime: "mei" | "simples" | "outro", faturamentoAnoCentavos: Centavos): number | null {
  if (regime === "mei") return (faturamentoAnoCentavos / LIMITE_MEI_CENTAVOS) * 100;
  if (regime === "simples") return (faturamentoAnoCentavos / LIMITE_SIMPLES_CENTAVOS) * 100;
  return null;
}
