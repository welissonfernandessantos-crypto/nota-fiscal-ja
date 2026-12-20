import { useCallback, useEffect, useState } from "react";
import { api } from "./lib/api";

export interface Painel {
  perfil: { nome: string | null; email_login: string | null; notas_gratis_restantes: number; creditos_indicacao: number };
  empresa: { id: string; razao_social: string; cnpj: string; regime: string | null; aliquota_iss: number | null; email_avisos: string | null; etapas_concluidas: string[]; sem_cnpj?: boolean } | null;
  certificado: { titular: string; valido_ate: string } | null;
  progressoCadastro: number;
  faturamentoMes: number;
  faturamentoAno: number;
  notasMes: number;
  issMes: number;
  percentualLimite: number | null;
  porMes: Record<string, number>;
  caixaMes?: { temExtrato: boolean; entradas: number; saidas: number; resultado: number };
  suporte?: { whatsapp: string | null; email: string | null; produto: string };
  notas: { id: string; status: string; valorCentavos: number | null; data: string; tomador: string | null }[];
}

export function usePainel() {
  const [painel, setPainel] = useState<Painel | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const recarregar = useCallback(async () => {
    setCarregando(true);
    try { setPainel(await api<Painel>("/api/painel")); setErro(null); } catch (e) { setErro((e as Error).message); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { recarregar(); }, [recarregar]);
  return { painel, erro, carregando, recarregar };
}
