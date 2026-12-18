import { lerConfiguracao } from "@/lib/configuracao";
import { supabaseServico } from "@/lib/supabase/servidor";
import { FormConfiguracao } from "../FormConfiguracao";

export const dynamic = "force-dynamic";

export default async function Configuracoes() {
  const cfg = await lerConfiguracao();
  const { data: segredos } = await supabaseServico().from("segredos_plataforma").select("nome");
  return (
    <>
      <h1>Configurações</h1>
      <FormConfiguracao inicial={{ ...cfg, segredosCadastrados: segredos ?? [] }} primeiroAcesso={false} />
    </>
  );
}
