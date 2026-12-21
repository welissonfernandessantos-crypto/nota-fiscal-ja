-- Extrato bancário e balanço (fluxo de caixa).
-- Cada importação de arquivo vira uma linha em importacoes_extrato; cada movimentação, em lancamentos.
-- Valor em centavos: positivo = entrou, negativo = saiu.

create table if not exists importacoes_extrato (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete cascade,
  nome_arquivo text not null,
  formato text not null check (formato in ('ofx', 'csv')),
  banco text,
  periodo_inicio date,
  periodo_fim date,
  quantidade int not null default 0,
  criado_por uuid references perfis (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index if not exists importacoes_extrato_empresa on importacoes_extrato (empresa_id, criado_em desc);

create table if not exists lancamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete cascade,
  importacao_id uuid references importacoes_extrato (id) on delete cascade,
  origem text not null default 'extrato' check (origem in ('extrato', 'manual')),
  data date not null,
  descricao text not null,
  valor_centavos bigint not null check (valor_centavos <> 0),
  categoria text,
  chave text not null, -- evita importar a mesma movimentação duas vezes
  criado_em timestamptz not null default now(),
  unique (empresa_id, chave)
);
create index if not exists lancamentos_empresa_data on lancamentos (empresa_id, data desc);

alter table importacoes_extrato enable row level security;
alter table lancamentos enable row level security;

drop policy if exists importacoes_dono on importacoes_extrato;
create policy importacoes_dono on importacoes_extrato for all
  using (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()))
  with check (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()));
drop policy if exists importacoes_admin on importacoes_extrato;
create policy importacoes_admin on importacoes_extrato for select using (eh_admin());

drop policy if exists lancamentos_dono on lancamentos;
create policy lancamentos_dono on lancamentos for all
  using (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()))
  with check (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()));
drop policy if exists lancamentos_admin on lancamentos;
create policy lancamentos_admin on lancamentos for select using (eh_admin());

-- Prestador sem CNPJ (autônomo): entra com CPF para usar extrato e balanço. Não emite nota.
-- O CPF fica na mesma coluna "cnpj" (só dígitos, 11 em vez de 14) para manter a regra de um documento por conta.
alter table empresas add column if not exists sem_cnpj boolean not null default false;
