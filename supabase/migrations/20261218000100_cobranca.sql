-- Consome, de forma atômica, a forma de pagamento gratuita escolhida para uma nota.
-- Devolve false se o saldo acabou entre a decisão e a confirmação (o servidor então recalcula).
create or replace function consumir_cobranca(p_usuario uuid, p_tipo text) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if p_tipo = 'gratis_boas_vindas' then
    update perfis set notas_gratis_restantes = notas_gratis_restantes - 1
      where id = p_usuario and notas_gratis_restantes > 0;
  elsif p_tipo = 'credito_indicacao' then
    update perfis set creditos_indicacao = creditos_indicacao - 1
      where id = p_usuario and creditos_indicacao > 0;
  elsif p_tipo in ('plano', 'excedente_plano') then
    update assinaturas set notas_usadas_ciclo = notas_usadas_ciclo + 1
      where usuario_id = p_usuario and status in ('ativa', 'tolerancia')
        and (p_tipo = 'excedente_plano' or notas_usadas_ciclo < (plano_snapshot->>'notasIncluidas')::int);
  else
    return true; -- avulsa: nada a consumir
  end if;
  get diagnostics n = row_count;
  return n = 1;
end;
$$;
revoke execute on function consumir_cobranca(uuid, text) from public, anon, authenticated;

-- Quem assina um plano antes da primeira nota não ganha as notas grátis de boas-vindas.
create or replace function ao_criar_assinatura() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from notas n join empresas e on e.id = n.empresa_id
                 where e.dono_id = new.usuario_id and n.status = 'autorizada') then
    update perfis set notas_gratis_restantes = 0, entrou_assinando = true where id = new.usuario_id;
  end if;
  return new;
end;
$$;
create trigger ao_criar_assinatura after insert on assinaturas
  for each row execute function ao_criar_assinatura();

-- Recompensa por indicação: quando o convidado paga a primeira nota, quem convidou ganha créditos.
create or replace function recompensar_indicacao(p_convidado uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  c record;
  cfg jsonb;
  ja_no_mes int;
begin
  select precos->'indicacao' into cfg from configuracao_plataforma where id = 1;
  if cfg is null or not (cfg->>'ativa')::boolean then return; end if;
  select * into c from convites where usuario_id = p_convidado and not recompensa_paga and convidado_por is not null for update;
  if not found then return; end if;
  select count(*) into ja_no_mes from convites
    where convidado_por = c.convidado_por and recompensa_paga and atualizado_em >= date_trunc('month', now());
  update convites set status = 'pagante', recompensa_paga = true, atualizado_em = now() where id = c.id;
  if ja_no_mes < coalesce((cfg->>'limitePorMes')::int, 0) then
    update perfis set creditos_indicacao = creditos_indicacao + coalesce((cfg->>'notasGratisPorIndicacao')::int, 0)
      where id = c.convidado_por;
  end if;
end;
$$;
revoke execute on function recompensar_indicacao(uuid) from public, anon, authenticated;
