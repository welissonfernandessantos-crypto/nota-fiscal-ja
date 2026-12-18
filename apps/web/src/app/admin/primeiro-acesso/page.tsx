import { redirect } from "next/navigation";
import { lerConfiguracao } from "@/lib/configuracao";
import { supabaseServico } from "@/lib/supabase/servidor";
import { FormConfiguracao } from "../FormConfiguracao";

export const dynamic = "force-dynamic";

export default async function PrimeiroAcesso() {
  const cfg = await lerConfiguracao();
  if (cfg.primeiro_acesso_concluido) redirect("/admin");
  const { data: segredos } = await supabaseServico().from("segredos_plataforma").select("nome");
  return (
    <>
      <h1>Bem-vindo! Vamos configurar a plataforma</h1>
      <p className="suave">Você é o primeiro acesso, por isso virou administrador. Nada disso fica no código: tudo pode ser mudado depois em Configurações. Os preços aprovados já vêm preenchidos em Preços.</p>
      <FormConfiguracao inicial={{ ...cfg, segredosCadastrados: segredos ?? [] }} primeiroAcesso />
    </>
  );
}
