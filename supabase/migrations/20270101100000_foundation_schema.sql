-- FLOW Connect · Fase 1 · Estrutura organizacional, vínculo, papéis, termos e auditoria.
-- Toda tabela corporativa carrega org_id e usa FK composta (org_id, id) para que um
-- relacionamento entre organizações diferentes seja impossível já no banco.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role, supabase_auth_admin;

-- O Supabase concede acesso amplo por padrão. Aqui a regra é negar por padrão.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;
alter default privileges in schema private revoke execute on functions from public;

create type public.entity_status as enum ('active', 'inactive');
create type public.member_status as enum ('pending', 'active', 'suspended', 'terminated');
create type public.terms_kind as enum ('terms_of_use', 'privacy_policy');

-- Organização ---------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status public.entity_status not null default 'active',
  timezone text not null default 'America/Sao_Paulo',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  name text not null check (char_length(name) between 2 and 120),
  status public.entity_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id)
);
create unique index companies_org_name_key on public.companies (org_id, lower(name));

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  company_id uuid not null,
  name text not null check (char_length(name) between 2 and 120),
  city text check (char_length(city) <= 120),
  state text check (state ~ '^[A-Z]{2}$'),
  status public.entity_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, company_id, id),
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict
);
create unique index branches_company_name_key on public.branches (company_id, lower(name));

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  company_id uuid not null,
  branch_id uuid,
  name text not null check (char_length(name) between 2 and 120),
  status public.entity_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, company_id, id),
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, company_id, branch_id)
    references public.branches (org_id, company_id, id) on delete restrict
);
create unique index departments_name_key
  on public.departments (company_id, branch_id, lower(name)) nulls not distinct;
create index departments_branch_idx on public.departments (branch_id);

create table public.allowed_domains (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  company_id uuid,
  -- Único em todo o sistema: um domínio só pode apontar para uma organização.
  domain text not null unique check (
    domain = lower(domain)
    and char_length(domain) <= 253
    and domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])$'
  ),
  status public.entity_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict
);
create index allowed_domains_org_idx on public.allowed_domains (org_id);

-- Vínculo -------------------------------------------------------------------

-- Lista oficial de colaboradores. É a única fonte de empresa, setor, cargo e matrícula.
create table public.employee_roster (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  company_id uuid not null,
  branch_id uuid,
  department_id uuid,
  work_email text not null check (work_email = lower(btrim(work_email)) and char_length(work_email) <= 254),
  registration_number text check (char_length(registration_number) between 1 and 40),
  full_name text not null check (char_length(full_name) between 2 and 160),
  job_title text check (char_length(job_title) <= 120),
  hired_on date,
  status public.entity_status not null default 'active',
  source text not null default 'manual' check (source in ('manual', 'import', 'approval', 'bootstrap')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  unique (work_email),
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, company_id, branch_id)
    references public.branches (org_id, company_id, id) on delete restrict,
  foreign key (org_id, company_id, department_id)
    references public.departments (org_id, company_id, id) on delete restrict
);
create unique index roster_registration_key
  on public.employee_roster (company_id, registration_number) where registration_number is not null;
create index roster_list_idx on public.employee_roster (org_id, full_name, id);
create index roster_company_idx on public.employee_roster (company_id);
create index roster_branch_idx on public.employee_roster (branch_id);
create index roster_department_idx on public.employee_roster (department_id);

-- Conta corporativa. Separada de auth.users e ligada a uma linha da lista oficial.
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete restrict,
  roster_id uuid unique,
  -- Empresa do domínio usado no cadastro: define quem pode analisar uma conta pendente.
  requested_company_id uuid,
  requested_name text check (char_length(requested_name) between 2 and 160),
  requested_registration text check (char_length(requested_registration) between 1 and 40),
  email text not null unique,
  status public.member_status not null default 'pending',
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  check (status <> 'active' or roster_id is not null),
  foreign key (org_id, roster_id) references public.employee_roster (org_id, id) on delete restrict,
  foreign key (org_id, requested_company_id) references public.companies (org_id, id) on delete restrict
);
create index users_org_status_idx on public.users (org_id, status, created_at desc);

create table public.profiles (
  user_id uuid primary key,
  org_id uuid not null,
  display_name text not null check (char_length(display_name) between 2 and 80),
  nickname text check (char_length(nickname) <= 40),
  bio text check (char_length(bio) <= 280),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);

-- Papéis e permissões -------------------------------------------------------

create table public.permissions (
  key text primary key check (key ~ '^[a-z]+\.[a-z_]+$'),
  label text not null,
  description text not null
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  -- Nulo = papel padrão do sistema, igual para todas as organizações.
  org_id uuid references public.organizations (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 2 and 60),
  description text check (char_length(description) <= 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (org_id, key)
);

create table public.role_permissions (
  role_id uuid not null references public.roles (id) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  primary key (role_id, permission_key)
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  user_id uuid not null,
  role_id uuid not null references public.roles (id) on delete cascade,
  -- Nulo = vale para toda a organização. Preenchido = somente aquela empresa.
  company_id uuid,
  granted_by uuid,
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, role_id, company_id),
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade,
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete cascade
);
create index user_roles_role_idx on public.user_roles (role_id);
create index user_roles_org_idx on public.user_roles (org_id);

-- Concessão do primeiro administrador, consumida quando ele ativa a própria conta.
create table private.initial_grants (
  roster_id uuid primary key references public.employee_roster (id) on delete cascade,
  role_id uuid not null references public.roles (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Termos --------------------------------------------------------------------

create table public.terms_versions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  kind public.terms_kind not null,
  version integer not null check (version > 0),
  title text not null check (char_length(title) between 3 and 160),
  body text not null check (char_length(body) between 20 and 60000),
  published_at timestamptz not null default now(),
  published_by uuid,
  unique (org_id, id),
  unique (org_id, kind, version)
);

create table public.terms_acceptances (
  org_id uuid not null,
  user_id uuid not null,
  terms_id uuid not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, terms_id),
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade,
  foreign key (org_id, terms_id) references public.terms_versions (org_id, id) on delete restrict
);
create index terms_acceptances_terms_idx on public.terms_acceptances (terms_id);

-- Auditoria -----------------------------------------------------------------

-- Sem FK para o ator: o registro precisa sobreviver à exclusão da conta.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id) on delete restrict,
  company_id uuid,
  actor_id uuid,
  actor_label text not null,
  action text not null,
  target_type text not null,
  target_id uuid,
  target_label text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_org_idx on public.audit_logs (org_id, id desc);

create function private.reject_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = 'AUDIT_IMMUTABLE';
end $$;

create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function private.reject_change();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function private.reject_change();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations','companies','branches','departments','allowed_domains',
                           'employee_roster','users','profiles','roles'] loop
    execute format('create trigger touch_updated_at before update on public.%I
                    for each row execute function private.touch_updated_at()', t);
  end loop;
end $$;

-- Papéis padrão -------------------------------------------------------------

insert into public.permissions (key, label, description) values
  ('org.manage',       'Gerenciar organização',      'Alterar o nome e o fuso horário da organização.'),
  ('structure.manage', 'Gerenciar estrutura',        'Criar e alterar empresas, filiais e departamentos.'),
  ('domains.manage',   'Gerenciar domínios',         'Autorizar ou desativar domínios de e-mail.'),
  ('members.read',     'Consultar colaboradores',    'Ver a lista oficial e a situação das contas.'),
  ('members.manage',   'Gerenciar vínculos',         'Cadastrar, aprovar, suspender e desligar colaboradores.'),
  ('roles.assign',     'Atribuir papéis',            'Conceder ou retirar papéis de colaboradores.'),
  ('roles.manage',     'Gerenciar papéis',           'Criar e alterar papéis personalizados.'),
  ('terms.manage',     'Gerenciar termos',           'Publicar versões dos termos e da política de privacidade.'),
  ('metrics.read',     'Consultar indicadores',      'Ver indicadores agregados.'),
  ('audit.read',       'Consultar auditoria',        'Ver o histórico de ações administrativas.');

insert into public.roles (org_id, key, name, description) values
  (null, 'colaborador',   'Colaborador',       'Acesso padrão de todo colaborador ativo.'),
  (null, 'rh',            'Recursos Humanos',  'Gerencia vínculos dentro do seu escopo.'),
  (null, 'moderador',     'Moderador',         'Analisa denúncias. As permissões chegam com a moderação, na Fase 2.'),
  (null, 'administrador', 'Administrador',     'Administra estrutura, acesso e auditoria dentro do seu escopo.');

insert into public.role_permissions (role_id, permission_key)
select r.id, p.key from public.roles r cross join public.permissions p
where r.key = 'administrador'
   or (r.key = 'rh' and p.key in ('members.read', 'members.manage', 'metrics.read'));
