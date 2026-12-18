-- Nota Fiscal Já: esquema inicial
-- Nenhum dado do dono da plataforma é gravado aqui: o primeiro usuário vira administrador
-- e preenche tudo pelo assistente de primeiro acesso.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Perfis e papéis
-- ---------------------------------------------------------------------------
create type papel_usuario as enum ('admin', 'cliente');

create table perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text,
  email_login text,
  papel papel_usuario not null default 'cliente',
  notas_gratis_restantes int not null default 0,
  creditos_indicacao int not null default 0,
  entrou_assinando boolean not null default false,
  convite_id uuid,
  bloqueado boolean not null default false,
  anotacoes_internas text,
  criado_em timestamptz not null default now(),
  ultimo_acesso timestamptz
);

create or replace function eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfis where id = auth.uid() and papel = 'admin' and not bloqueado);
$$;

-- ---------------------------------------------------------------------------
-- Configuração da plataforma (linha única), preenchida no primeiro acesso
-- ---------------------------------------------------------------------------
create table configuracao_plataforma (
  id int primary key default 1 check (id = 1),
  primeiro_acesso_concluido boolean not null default false,
  nome_produto text not null default 'Nota Fiscal Já',
  empresa_razao_social text,
  empresa_cnpj text,
  empresa_endereco jsonb,
  suporte_email text,
  suporte_whatsapp text,
  logotipo_url text,
  chave_pix_recebimento text,
  conta_bancaria jsonb,
  gateway_pagamento text not null default 'simulado', -- simulado | asaas | mercadopago | pagarme
  ambiente_emissao text not null default 'homologacao' check (ambiente_emissao in ('homologacao', 'producao')),
  urls_sistema_nacional jsonb,
  versao_leiaute_dps text not null default '1.01',
  ia_modelo text not null default 'claude-haiku-5-5',
  ia_limite_mensal_usd numeric(10,2) not null default 0, -- 0 = sem limite
  precos jsonb not null,
  textos_convite jsonb not null default '{}'::jsonb,
  termos_uso text,
  politica_privacidade text,
  links_lojas jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

-- Chaves de API (gateway, IA, e-mail). Só o servidor (service role) lê; criptografadas pela aplicação.
create table segredos_plataforma (
  nome text primary key,
  valor_cifrado text not null,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references perfis (id)
);

create table historico_precos (
  id bigint generated always as identity primary key,
  alterado_por uuid references perfis (id),
  anterior jsonb,
  novo jsonb not null,
  alterado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Empresas dos clientes
-- ---------------------------------------------------------------------------
create table empresas (
  id uuid primary key default gen_random_uuid(),
  dono_id uuid not null references perfis (id) on delete cascade,
  cnpj text not null,
  razao_social text not null,
  nome_fantasia text,
  endereco jsonb,
  codigo_municipio text,
  municipio_aderiu_sn boolean,
  cnae_principal text,
  natureza_juridica text,
  regime text check (regime in ('mei', 'simples', 'presumido', 'real')),
  anexo_simples text check (anexo_simples in ('III', 'IV', 'V')),
  faturamento_12m_centavos bigint,
  aliquota_iss numeric(5,2),
  aliquota_sugerida numeric(5,2),
  aliquota_status text check (aliquota_status in ('sugerida', 'confirmada', 'conferida_contador', 'corrigida_admin')),
  codigo_servico_padrao text,
  inscricao_municipal text,
  email_avisos text,
  emails_copia text[] not null default '{}',
  avisos_opcionais jsonb not null default '{"relatorios": true, "certificado": true}'::jsonb,
  telefone text,
  serie_dps text not null default '1',
  proximo_numero_dps bigint not null default 1,
  etapas_concluidas text[] not null default '{cnpj}',
  etapas_puladas text[] not null default '{}',
  cadastro_atualizado_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  unique (dono_id, cnpj)
);
create index on empresas (dono_id);

-- Certificados A1: o conteúdo cifrado nunca é lido pelo app nem pelo painel, só pelo serviço de assinatura.
create table certificados (
  empresa_id uuid primary key references empresas (id) on delete cascade,
  pfx_cifrado text not null,      -- AES-256-GCM, chave de dados embrulhada pela chave mestra (KMS)
  senha_cifrada text not null,
  chave_dados_embrulhada text not null,
  titular text,
  cnpj_certificado text,
  valido_de timestamptz,
  valido_ate timestamptz not null,
  enviado_em timestamptz not null default now()
);

create table usos_certificado (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references empresas (id) on delete cascade,
  finalidade text not null,
  nota_id uuid,
  usado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Contatos (tomadores), notas, modelos e conversas
-- ---------------------------------------------------------------------------
create table contatos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete cascade,
  documento text not null,
  nome text not null,
  email text,
  telefone text,
  endereco jsonb,
  criado_em timestamptz not null default now(),
  unique (empresa_id, documento)
);

create type status_nota as enum ('rascunho', 'aguardando_pagamento', 'na_fila', 'processando', 'autorizada', 'rejeitada', 'cancelada');

create table notas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete cascade,
  criada_por uuid not null references perfis (id),
  tipo text not null default 'nfse',
  status status_nota not null default 'rascunho',
  rascunho jsonb not null,
  contato_id uuid references contatos (id),
  valor_centavos bigint,
  aliquota_iss numeric(5,2),
  valor_iss_centavos bigint,
  iss_retido boolean,
  competencia date,
  serie_dps text,
  numero_dps bigint,
  id_dps text,
  chave_acesso text unique,
  xml_nfse text,
  erros jsonb,
  cobranca jsonb,            -- decisão de cobrança (tipo e valor), fixada quando o cliente toca em Emitir
  pagamento_id uuid,
  modelo_id uuid,
  tentativas int not null default 0,
  criada_em timestamptz not null default now(),
  emitida_em timestamptz,
  cancelada_em timestamptz
);
create index on notas (empresa_id, criada_em desc);
create index on notas (status);

create table modelos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete cascade,
  nome text not null,
  rascunho jsonb not null,
  dia_recorrencia int check (dia_recorrencia between 1 and 28),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table conversas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references perfis (id) on delete cascade,
  empresa_id uuid references empresas (id) on delete cascade,
  nota_id uuid references notas (id) on delete set null,
  finalidade text not null default 'emissao', -- emissao | cadastro | ajuda | primeiro_acesso
  mensagens jsonb not null default '[]'::jsonb,
  custo_ia_microdolares bigint not null default 0,
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now()
);

create table avaliacoes (
  id uuid primary key default gen_random_uuid(),
  nota_id uuid not null references notas (id) on delete cascade,
  usuario_id uuid not null references perfis (id) on delete cascade,
  estrelas int not null check (estrelas between 1 and 5),
  texto text,
  criada_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Cobrança
-- ---------------------------------------------------------------------------
create table assinaturas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references perfis (id) on delete cascade,
  plano_id text not null,
  plano_snapshot jsonb not null,   -- preço vigente para o assinante até a próxima renovação
  periodicidade text not null default 'mensal' check (periodicidade in ('mensal', 'anual')),
  status text not null default 'ativa' check (status in ('ativa', 'tolerancia', 'cancelada', 'inadimplente')),
  ciclo_inicio date not null,
  ciclo_fim date not null,
  notas_usadas_ciclo int not null default 0,
  gateway_id text,
  criada_em timestamptz not null default now()
);
create index on assinaturas (usuario_id, status);

create table pagamentos (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references perfis (id) on delete cascade,
  nota_id uuid references notas (id) on delete set null,
  assinatura_id uuid references assinaturas (id) on delete set null,
  descricao text not null,
  valor_centavos bigint not null check (valor_centavos >= 0),
  metodo text not null check (metodo in ('pix', 'cartao', 'boleto')),
  status text not null default 'pendente' check (status in ('pendente', 'pago', 'recusado', 'expirado', 'estornado', 'credito')),
  gateway text not null,
  gateway_id text,
  pix_copia_cola text,
  pix_qrcode_base64 text,
  expira_em timestamptz,
  pago_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on pagamentos (usuario_id, criado_em desc);
create unique index on pagamentos (gateway, gateway_id) where gateway_id is not null;

-- ---------------------------------------------------------------------------
-- Convites e leads
-- ---------------------------------------------------------------------------
create table convites (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default encode(gen_random_bytes(6), 'hex'),
  convidado_por uuid references perfis (id) on delete set null,
  nome text,
  email text,
  whatsapp text,
  meio text check (meio in ('email', 'whatsapp', 'link')),
  status text not null default 'enviado' check (status in ('enviado', 'link_aberto', 'cadastrado', 'primeira_nota', 'pagante')),
  usuario_id uuid references perfis (id) on delete set null,
  recompensa_paga boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Empresas relacionadas (tomadores com CNPJ). Só dados de empresa, nunca pessoa física (LGPD).
create view leads_empresas as
  select c.documento as cnpj,
         max(c.nome) as nome,
         count(distinct n.id) as notas_recebidas,
         count(distinct e.dono_id) as clientes_distintos,
         max(n.emitida_em) as ultima_nota
  from contatos c
  join empresas e on e.id = c.empresa_id
  left join notas n on n.contato_id = c.id and n.status = 'autorizada'
  where length(c.documento) = 14
    and not exists (select 1 from empresas e2 where e2.cnpj = c.documento)
  group by c.documento;

create table auditoria (
  id bigint generated always as identity primary key,
  ator_id uuid references perfis (id),
  acao text not null,
  alvo text,
  detalhes jsonb,
  criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Primeiro acesso: o primeiro usuário vira administrador. Os seguintes são clientes.
-- ---------------------------------------------------------------------------
create or replace function ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ja_tem_admin boolean;
  gratis int;
begin
  perform pg_advisory_xact_lock(424242);
  select exists (select 1 from perfis where papel = 'admin') into ja_tem_admin;
  select coalesce((precos->>'notasGratisNovoCliente')::int, 3) into gratis from configuracao_plataforma where id = 1;
  insert into perfis (id, nome, email_login, papel, notas_gratis_restantes)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.email,
    case when ja_tem_admin then 'cliente'::papel_usuario else 'admin'::papel_usuario end,
    coalesce(gratis, 3)
  );
  return new;
end;
$$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function ao_criar_usuario();

-- Reserva o próximo número de DPS sem colisão entre emissões simultâneas.
create or replace function reservar_numero_dps(p_empresa uuid) returns table (serie text, numero bigint)
language plpgsql security definer set search_path = public as $$
begin
  return query
    update empresas set proximo_numero_dps = proximo_numero_dps + 1
    where id = p_empresa
    returning empresas.serie_dps, empresas.proximo_numero_dps - 1;
end;
$$;
revoke execute on function reservar_numero_dps(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Segurança por linha (RLS)
-- ---------------------------------------------------------------------------
alter table perfis enable row level security;
alter table configuracao_plataforma enable row level security;
alter table segredos_plataforma enable row level security;
alter table historico_precos enable row level security;
alter table empresas enable row level security;
alter table certificados enable row level security;
alter table usos_certificado enable row level security;
alter table contatos enable row level security;
alter table notas enable row level security;
alter table modelos enable row level security;
alter table conversas enable row level security;
alter table avaliacoes enable row level security;
alter table assinaturas enable row level security;
alter table pagamentos enable row level security;
alter table convites enable row level security;
alter table auditoria enable row level security;

-- Perfis: cada um vê o seu; admin vê todos. Papel e saldos só mudam pelo servidor.
create policy perfis_ler on perfis for select using (id = auth.uid() or eh_admin());
create policy perfis_admin on perfis for update using (eh_admin());

-- Configuração: qualquer usuário logado lê (preços, textos); só admin altera.
create policy config_ler on configuracao_plataforma for select using (auth.role() = 'authenticated');
create policy config_admin on configuracao_plataforma for all using (eh_admin()) with check (eh_admin());
create policy historico_precos_admin on historico_precos for select using (eh_admin());
-- segredos_plataforma: nenhuma policy = só service role.

create policy empresas_dono on empresas for all using (dono_id = auth.uid()) with check (dono_id = auth.uid());
create policy empresas_admin on empresas for select using (eh_admin());
create policy empresas_admin_alterar on empresas for update using (eh_admin());

-- certificados: nenhuma policy de leitura direta. A visão certificados_publicos usa as policies abaixo via função.
create or replace function certificado_visivel(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_admin() or exists (select 1 from empresas where id = p_empresa and dono_id = auth.uid());
$$;
create view certificados_publicos as
  select c.empresa_id, c.titular, c.cnpj_certificado, c.valido_de, c.valido_ate, c.enviado_em
  from certificados c
  where certificado_visivel(c.empresa_id);
grant select on certificados_publicos to authenticated;
create policy certificados_apagar on certificados for delete using (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()));
create policy usos_cert_ler on usos_certificado for select using (certificado_visivel(empresa_id));

create policy contatos_dono on contatos for all
  using (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()))
  with check (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()));
create policy contatos_admin on contatos for select using (eh_admin());

-- Notas: o cliente lê as suas; criação e mudança de status passam pelo servidor.
create policy notas_ler on notas for select using (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()) or eh_admin());

create policy modelos_dono on modelos for all
  using (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()))
  with check (exists (select 1 from empresas where id = empresa_id and dono_id = auth.uid()));

create policy conversas_ler on conversas for select using (usuario_id = auth.uid() or eh_admin());

create policy avaliacoes_dono on avaliacoes for insert with check (usuario_id = auth.uid());
create policy avaliacoes_ler on avaliacoes for select using (usuario_id = auth.uid() or eh_admin());

create policy assinaturas_ler on assinaturas for select using (usuario_id = auth.uid() or eh_admin());
create policy pagamentos_ler on pagamentos for select using (usuario_id = auth.uid() or eh_admin());

create policy convites_ler on convites for select using (convidado_por = auth.uid() or eh_admin());
create policy convites_criar on convites for insert with check (convidado_por = auth.uid());

create policy auditoria_admin on auditoria for select using (eh_admin());

-- Visões do painel: só admin.
revoke all on leads_empresas from anon, authenticated;

-- Linha inicial da configuração. Os preços abaixo são só a sugestão aprovada para o lançamento;
-- o administrador confirma ou muda no assistente de primeiro acesso.
insert into configuracao_plataforma (id, precos) values (1, '{
  "taxaAvulsa": {"tipo": "fixa", "valorCentavos": 490},
  "notasGratisNovoCliente": 3,
  "indicacao": {"ativa": true, "notasGratisPorIndicacao": 5, "limitePorMes": 20},
  "planos": [
    {"id": "inicial", "nome": "Inicial", "precoMensalCentavos": 2990, "precoAnualCentavos": 29900, "notasIncluidas": 15, "maxCnpjs": 1, "maxMembros": 0, "excedenteCentavos": 190, "recursos": [], "ativo": true},
    {"id": "profissional", "nome": "Profissional", "precoMensalCentavos": 5990, "precoAnualCentavos": 59900, "notasIncluidas": 60, "maxCnpjs": 1, "maxMembros": 1, "excedenteCentavos": 190, "recursos": ["envio_contador"], "ativo": true},
    {"id": "empresa", "nome": "Empresa", "precoMensalCentavos": 11990, "precoAnualCentavos": 119900, "notasIncluidas": 300, "maxCnpjs": 3, "maxMembros": 5, "excedenteCentavos": 190, "recursos": ["envio_contador", "equipe"], "ativo": true}
  ]
}'::jsonb);
