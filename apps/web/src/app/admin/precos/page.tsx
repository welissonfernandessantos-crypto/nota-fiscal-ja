import { lerConfiguracao } from "@/lib/configuracao";
import { supabaseServico } from "@/lib/supabase/servidor";
import { EditorPrecos } from "./EditorPrecos";

export const dynamic = "force-dynamic";

export default async function Precos() {
  const cfg = await lerConfiguracao();
  const { data: historico } = await supabaseServico().from("historico_precos").select("alterado_em, perfis(nome, email_login)").order("alterado_em", { ascending: false }).limit(10);
  return (
    <>
      <h1>Preços e planos</h1>
      <p className="suave">A nova taxa avulsa vale para as notas emitidas a partir da mudança. Assinantes mantêm o preço até a próxima renovação.</p>
      <EditorPrecos inicial={cfg.precos} />
      <div className="cartao">
        <h3>Histórico de mudanças</h3>
        {(historico ?? []).length === 0 ? <p className="suave">Nenhuma mudança ainda.</p> : (historico ?? []).map((h, i) => {
          const quem = h.perfis as unknown as { nome: string | null; email_login: string | null } | null;
          return <div key={i}>{new Date(h.alterado_em).toLocaleString("pt-BR")} · {quem?.nome ?? quem?.email_login}</div>;
        })}
      </div>
    </>
  );
}
