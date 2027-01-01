-- FLOW Connect · Área da plataforma: quem vende o produto cadastra e administra os clientes pela tela.
-- O dono da plataforma fica acima das organizações e fora delas: não é membro de nenhuma por ter esse papel
-- e só alcança as funções abaixo, que devolvem dados cadastrais e contagens, nunca o conteúdo de um cliente.

create table private.platform_admins (
  id uuid primary key default gen_random_uuid(),
  -- A conta é reconhecida pelo e-mail comprovado na sessão. Pode ser de qualquer domínio.
  email text not null unique check (private.email_domain(email) is not null and email = lower(btrim(email))),
  full_name text not null check (char_length(full_name) between 2 and 160),
  status public.entity_status not null default 'active',
  created_at timestamptz not null default now()
);

-- Textos copiados para cada cliente novo. Depois, cada cliente publica as próprias versões.
create table private.platform_terms (
  kind public.terms_kind primary key,
  body text not null check (char_length(body) between 20 and 60000),
  -- Nulo enquanto for a minuta que veio com o sistema.
  reviewed_at timestamptz
);

create table private.platform_logs (
  id bigint generated always as identity primary key,
  org_id uuid references public.organizations (id) on delete restrict,
  actor_email text not null,
  action text not null,
  target_label text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index platform_logs_org_idx on private.platform_logs (org_id, id desc);
create trigger platform_logs_immutable before update or delete on private.platform_logs
  for each row execute function private.reject_change();
create trigger platform_logs_no_truncate before truncate on private.platform_logs
  for each statement execute function private.reject_change();

alter table private.platform_admins enable row level security;
alter table private.platform_terms enable row level security;
alter table private.platform_logs enable row level security;
revoke all on private.platform_admins, private.platform_terms, private.platform_logs from public, anon, authenticated;

insert into private.platform_terms (kind, body) values
  ('terms_of_use', E'MINUTA. Este texto precisa de revisão jurídica antes do uso real.\n\nO FLOW Connect é de uso exclusivo de colaboradores ativos.\n\nA participação social é voluntária. Ninguém é obrigado a publicar fotos, informar hobbies, participar de comunidades ou conectar redes sociais, e quem não participa não é penalizado.\n\nA conta é individual e não pode ser compartilhada.'),
  ('privacy_policy', E'MINUTA. Este texto precisa de revisão jurídica antes do uso real, inclusive quanto à LGPD.\n\nTratamos nome, e-mail corporativo, matrícula, empresa, setor e cargo para confirmar o vínculo. As demais informações do perfil são opcionais.\n\nAções administrativas ficam registradas em auditoria. Os prazos de retenção ainda serão definidos pela organização.');

-- Autorização ---------------------------------------------------------------

create function private.is_platform_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.session_proved_email() and exists (
    select 1 from auth.users au
    join private.platform_admins pa on pa.email = lower(au.email) and pa.status = 'active'
    where au.id = auth.uid() and au.email_confirmed_at is not null and au.deleted_at is null
      and not coalesce(au.banned_until > now(), false)
  )
$$;

-- Toda a área, inclusive a leitura, exige a segunda etapa. Devolve o e-mail de quem age.
create function private.require_platform() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then perform private.fail('FORBIDDEN'); end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then perform private.fail('MFA_REQUIRED'); end if;
  return (select lower(email) from auth.users where id = auth.uid());
end $$;

-- Autoriza o primeiro dono. Só quem opera o banco executa: não existe tela aberta para assumir a plataforma.
-- Os donos seguintes são autorizados por um dono, em /plataforma/equipe.
create function private.authorize_platform_admin(p_email text, p_full_name text) returns void
language sql security definer set search_path = '' as $$
  insert into private.platform_admins (email, full_name) values (lower(btrim(p_email)), btrim(p_full_name))
  on conflict (email) do update set full_name = excluded.full_name, status = 'active'
$$;

-- Mesmo nome e assinatura do hook já ativado no painel. Passa a aceitar também os donos da plataforma.
create or replace function private.before_user_created(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(btrim(event -> 'user' ->> 'email')); v_domain text := private.email_domain(v_email);
begin
  if v_domain is not null and (
    exists (select 1 from private.platform_admins where email = v_email and status = 'active')
    or exists (
      select 1
      from public.allowed_domains d
      join public.organizations o on o.id = d.org_id and o.status = 'active'
      left join public.companies c on c.id = d.company_id
      where d.domain = v_domain and d.status = 'active' and coalesce(c.status, 'active') = 'active'
    )
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'DOMAIN_NOT_ALLOWED'));
end $$;

create or replace function public.my_access_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_state text;
  v_user public.users;
begin
  if auth.uid() is null then return jsonb_build_object('state', 'none'); end if;
  if not private.session_proved_email() then return jsonb_build_object('state', 'unconfirmed'); end if;
  v_state := private.access_state(auth.uid());
  select * into v_user from public.users where id = auth.uid();
  return jsonb_build_object(
    'state', v_state,
    'email', v_user.email,
    'profile_completed', exists (
      select 1 from public.profiles where user_id = auth.uid() and completed_at is not null),
    'request_sent', v_user.requested_name is not null,
    'platform', private.is_platform_admin(),
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1')
  );
end $$;

-- O autor só é identificado na auditoria de um cliente quando pertence a ele.
create or replace function private.audit(
  p_org uuid, p_action text, p_target_type text, p_target_id uuid, p_target_label text,
  p_company uuid default null, p_details jsonb default '{}'::jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs
    (org_id, company_id, actor_id, actor_label, action, target_type, target_id, target_label, details)
  select p_org, p_company, u.id,
    coalesce(u.email, case when private.is_platform_admin() then 'equipe FLOW Connect' else 'sistema' end),
    p_action, p_target_type, p_target_id, p_target_label, jsonb_strip_nulls(coalesce(p_details, '{}'))
  from (select 1) one
  left join public.users u on u.id = auth.uid() and u.org_id = p_org
$$;

-- Domínios ------------------------------------------------------------------

-- Regra única para autorizar um domínio, usada pelo cliente e pela plataforma.
create function private.check_domain(p_domain text) returns text
language plpgsql immutable set search_path = '' as $$
declare v_domain text := lower(btrim(p_domain));
begin
  if private.email_domain('a@' || v_domain) is distinct from v_domain then perform private.fail('INVALID_DOMAIN'); end if;
  -- Provedores abertos a qualquer pessoa anulariam o cadastro fechado.
  if v_domain in ('gmail.com', 'googlemail.com', 'outlook.com', 'outlook.com.br', 'hotmail.com', 'hotmail.com.br',
    'live.com', 'msn.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'me.com', 'aol.com', 'proton.me',
    'protonmail.com', 'gmx.com', 'zoho.com', 'bol.com.br', 'uol.com.br', 'terra.com.br', 'ig.com.br') then
    perform private.fail('PUBLIC_DOMAIN');
  end if;
  return v_domain;
end $$;

create or replace function public.configure_domain(p_domain text, p_company uuid, p_status public.entity_status) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m private.member;
  v_domain text;
  v_row public.allowed_domains;
begin
  m := private.require_admin('domains.manage', p_company);
  v_domain := private.check_domain(p_domain);
  perform private.lock_org(m.org_id);
  select * into v_row from public.allowed_domains where domain = v_domain for update;
  if v_row.id is null then
    insert into public.allowed_domains (org_id, company_id, domain, status)
    values (m.org_id, p_company, v_domain, p_status) returning * into v_row;
  else
    if v_row.org_id <> m.org_id then perform private.fail('DOMAIN_UNAVAILABLE'); end if;
    -- Alterar um domínio exige permissão também no escopo em que ele está hoje.
    perform private.require_admin('domains.manage', v_row.company_id);
    update public.allowed_domains set company_id = p_company, status = p_status where id = v_row.id;
    perform private.ensure_admin_remains(m.org_id);
  end if;
  perform private.audit(m.org_id, 'domain.configured', 'domain', v_row.id, v_domain, p_company,
    jsonb_build_object('status', p_status));
  return v_row.id;
end $$;

-- Clientes ------------------------------------------------------------------

create function private.log_platform(p_actor text, p_org uuid, p_action text, p_label text, p_details jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into private.platform_logs (org_id, actor_email, action, target_label, details)
  values (p_org, p_actor, p_action, p_label, jsonb_strip_nulls(p_details))
$$;

-- Tudo o que a plataforma enxerga de um cliente: cadastro e contagens.
create function private.client_json(o public.organizations) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', o.id, 'name', o.name, 'status', o.status, 'created_at', o.created_at,
    'companies', (select count(*) from public.companies where org_id = o.id and status = 'active'),
    'roster', (select count(*) from public.employee_roster where org_id = o.id and status = 'active'),
    'accounts', (select count(*) from public.users where org_id = o.id and status = 'active'),
    'domains', (select coalesce(jsonb_agg(domain order by created_at, domain), '[]') from public.allowed_domains
                where org_id = o.id and status = 'active'),
    'admin', (select jsonb_build_object('name', r.full_name, 'email', r.work_email,
                'pending', exists (select 1 from private.initial_grants g where g.roster_id = r.id))
              from public.employee_roster r where r.org_id = o.id and r.source = 'bootstrap'
              order by r.created_at limit 1)
  )
$$;

create function public.platform_clients(p_query text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_query text := private.norm(left(p_query, 120));
begin
  perform private.require_platform();
  return jsonb_build_object(
    'active', (select count(*) from public.organizations where status = 'active'),
    'suspended', (select count(*) from public.organizations where status = 'inactive'),
    'waiting', (select count(*) from private.initial_grants g join public.employee_roster r on r.id = g.roster_id
                join public.organizations o on o.id = r.org_id and o.status = 'active'),
    'clients', (select coalesce(jsonb_agg(private.client_json(f) order by f.created_at desc, f.id), '[]') from (
      select o.* from public.organizations o
      where v_query = '' or position(v_query in private.norm(o.name)) > 0
        or exists (select 1 from public.allowed_domains d where d.org_id = o.id and position(v_query in d.domain) > 0)
      order by o.created_at desc, o.id limit 100) f)
  );
end $$;

create function public.platform_client(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_org public.organizations;
begin
  perform private.require_platform();
  select * into v_org from public.organizations where id = p_id;
  if v_org.id is null then return null; end if;
  return private.client_json(v_org) || jsonb_build_object('history', (
    select coalesce(jsonb_agg(to_jsonb(l) order by l.id desc), '[]') from (
      select id, actor_email, action, target_label, details, created_at from private.platform_logs
      where org_id = p_id order by id desc limit 50) l));
end $$;

create function private.check_first_access(p_domain text, p_admin_email text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_domain text := private.check_domain(p_domain);
begin
  if private.email_domain(p_admin_email) is distinct from v_domain then perform private.fail('ADMIN_DOMAIN'); end if;
  return v_domain;
end $$;

create function public.platform_create_client(
  p_name text, p_company text, p_domain text, p_admin_name text, p_admin_email text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_actor text := private.require_platform();
  v_domain text := private.check_first_access(p_domain, p_admin_email);
  v_name text := btrim(p_name);
  v_base text; v_slug text; v_n int := 1; v_org uuid;
begin
  -- Serializa os cadastros: o identificador e o domínio são conferidos sem disputa.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('flow.platform'));
  if exists (select 1 from public.allowed_domains where domain = v_domain) then perform private.fail('DOMAIN_TAKEN'); end if;

  v_base := coalesce(nullif(btrim(regexp_replace(private.norm(v_name), '[^a-z0-9]+', '-', 'g'), '-'), ''), 'cliente');
  v_slug := v_base;
  while exists (select 1 from public.organizations where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  v_org := private.bootstrap_organization(v_name, v_slug, coalesce(nullif(btrim(p_company), ''), v_name), v_domain,
    p_admin_email, btrim(p_admin_name),
    (select body from private.platform_terms where kind = 'terms_of_use'),
    (select body from private.platform_terms where kind = 'privacy_policy'));
  perform private.log_platform(v_actor, v_org, 'client.created', v_name,
    jsonb_build_object('domain', v_domain, 'admin', lower(btrim(p_admin_email))));
  return v_org;
end $$;

create function public.platform_rename_client(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_actor text := private.require_platform(); v_old text;
begin
  select name into v_old from public.organizations where id = p_id for update;
  if v_old is null then perform private.fail('NOT_FOUND'); end if;
  update public.organizations set name = btrim(p_name) where id = p_id;
  perform private.audit(p_id, 'organization.updated', 'organization', p_id, btrim(p_name));
  perform private.log_platform(v_actor, p_id, 'client.renamed', btrim(p_name), jsonb_build_object('from', v_old));
end $$;

-- Suspender vale na consulta seguinte de todas as pessoas do cliente, porque access_state relê a organização.
-- Nada é apagado, e o cliente reativado volta como estava.
create function public.platform_set_client_status(p_id uuid, p_status public.entity_status, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_actor text := private.require_platform(); v_org public.organizations; v_action text;
begin
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then perform private.fail('REASON_REQUIRED'); end if;
  select * into v_org from public.organizations where id = p_id for update;
  if v_org.id is null then perform private.fail('NOT_FOUND'); end if;
  if v_org.status = p_status then return; end if;
  update public.organizations set status = p_status where id = p_id;
  v_action := case p_status when 'active' then 'reactivated' else 'suspended' end;
  perform private.audit(p_id, 'organization.' || v_action, 'organization', p_id, v_org.name, null,
    jsonb_build_object('reason', btrim(p_reason)));
  perform private.log_platform(v_actor, p_id, 'client.' || v_action, v_org.name, jsonb_build_object('reason', btrim(p_reason)));
end $$;

-- Corrige domínio e primeiro administrador digitados errado. Só enquanto ninguém entrou com esse papel:
-- depois disso a plataforma não consegue nomear administradores dentro de um cliente.
create function public.platform_fix_first_access(p_id uuid, p_domain text, p_admin_name text, p_admin_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_actor text := private.require_platform();
  v_domain text := private.check_first_access(p_domain, p_admin_email);
  v_email text := lower(btrim(p_admin_email));
  v_roster public.employee_roster;
  v_old text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('flow.platform'));
  -- A mesma trava de linha usada por activate_membership: a correção e a ativação nunca valem ao mesmo tempo.
  select r.* into v_roster from public.employee_roster r
  where r.org_id = p_id and r.source = 'bootstrap' order by r.created_at limit 1 for update;
  if v_roster.id is null then perform private.fail('NOT_FOUND'); end if;
  if not exists (select 1 from private.initial_grants where roster_id = v_roster.id) then perform private.fail('FIRST_ACCESS_DONE'); end if;

  v_old := private.email_domain(v_roster.work_email);
  if v_domain <> v_old then
    if exists (select 1 from public.allowed_domains where domain = v_domain) then perform private.fail('DOMAIN_TAKEN'); end if;
    update public.allowed_domains set domain = v_domain where org_id = p_id and domain = v_old;
    -- Quem entrou pelo domínio errado só tem um pedido pendente, sem conteúdo. Sai para não ficar preso a este cliente.
    delete from public.users where org_id = p_id and roster_id is null and private.email_domain(email) = v_old;
  end if;
  update public.employee_roster set work_email = v_email, full_name = btrim(p_admin_name) where id = v_roster.id;
  perform private.audit(p_id, 'organization.first_access', 'organization', p_id, v_email);
  perform private.log_platform(v_actor, p_id, 'client.first_access', v_email, jsonb_build_object('domain', v_domain));
end $$;

-- Donos e textos padrão -----------------------------------------------------

create function public.platform_team() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_actor text := private.require_platform();
begin
  return (select jsonb_agg(jsonb_build_object('id', id, 'email', email, 'name', full_name, 'status', status, 'me', email = v_actor)
    order by status, full_name) from private.platform_admins);
end $$;

create function public.platform_save_admin(p_email text, p_name text, p_status public.entity_status) returns void
language plpgsql security definer set search_path = '' as $$
declare v_actor text; v_email text := lower(btrim(p_email));
begin
  -- Trava antes de conferir quem age: dois donos não conseguem se retirar ao mesmo tempo.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('flow.platform'));
  v_actor := private.require_platform();
  if private.email_domain(v_email) is null then perform private.fail('INVALID_INPUT'); end if;
  if v_email = v_actor and p_status <> 'active' then perform private.fail('SELF_CHANGE'); end if;
  insert into private.platform_admins (email, full_name, status) values (v_email, btrim(p_name), p_status)
  on conflict (email) do update set full_name = excluded.full_name, status = excluded.status;
  perform private.log_platform(v_actor, null, 'team.' || p_status::text, v_email);
end $$;

create function public.platform_terms() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_platform();
  return (select jsonb_agg(to_jsonb(t) order by t.kind) from private.platform_terms t);
end $$;

create function public.platform_save_terms(p_kind public.terms_kind, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_actor text := private.require_platform();
begin
  update private.platform_terms set body = btrim(p_body), reviewed_at = now() where kind = p_kind;
  perform private.log_platform(v_actor, null, 'terms.updated', p_kind::text);
end $$;

revoke execute on all functions in schema private from public, anon;
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.platform_clients(text), public.platform_client(uuid),
  public.platform_create_client(text, text, text, text, text),
  public.platform_rename_client(uuid, text),
  public.platform_set_client_status(uuid, public.entity_status, text),
  public.platform_fix_first_access(uuid, text, text, text),
  public.platform_team(), public.platform_save_admin(text, text, public.entity_status),
  public.platform_terms(), public.platform_save_terms(public.terms_kind, text)
to authenticated;
