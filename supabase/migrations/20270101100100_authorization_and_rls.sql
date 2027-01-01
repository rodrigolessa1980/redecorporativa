-- FLOW Connect · Fase 1 · Funções de autorização e Row Level Security.
-- Nenhuma decisão usa org_id, cargo ou papel vindos do cliente ou de um JWT antigo:
-- o estado do vínculo é relido do banco em toda consulta.

-- Domínio de um endereço válido, ou nulo. Aceita só ASCII, um único @ e nenhum apelido com "+".
create function private.email_domain(p_email text) returns text
language sql immutable set search_path = '' as $$
  select case
    when lower(btrim(p_email)) ~ '^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])$'
      and char_length(btrim(p_email)) <= 254
    then split_part(lower(btrim(p_email)), '@', 2)
  end
$$;

-- Termos vigentes que o usuário ainda não aceitou. Sem termos publicados, bloqueia.
create function private.terms_ok(p_user uuid, p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) = 2 and bool_and(a.user_id is not null)
  from (
    select distinct on (kind) id from public.terms_versions
    where org_id = p_org order by kind, version desc
  ) t
  left join public.terms_acceptances a on a.terms_id = t.id and a.user_id = p_user
$$;

-- Fonte única da situação de acesso. Qualquer resultado diferente de 'active' nega dados corporativos.
create function private.access_state(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when au.deleted_at is not null or coalesce(au.banned_until > now(), false) then 'blocked'
      when au.email_confirmed_at is null then 'unconfirmed'
      when u.id is null then 'unregistered'
      when u.status in ('suspended', 'terminated') then u.status::text
      when o.status <> 'active' or lower(au.email) <> u.email or d.id is null then 'blocked'
      when u.status = 'pending' then 'pending'
      when r.id is null or r.status <> 'active' or r.work_email <> u.email or c.status <> 'active' then 'blocked'
      when not private.terms_ok(u.id, u.org_id) then 'terms'
      else 'active'
    end
    from auth.users au
    left join public.users u on u.id = au.id
    left join public.organizations o on o.id = u.org_id
    left join public.allowed_domains d
      on d.domain = private.email_domain(au.email) and d.org_id = u.org_id and d.status = 'active'
    left join public.employee_roster r on r.id = u.roster_id and r.org_id = u.org_id
    left join public.companies c on c.id = r.company_id and c.org_id = u.org_id
    where au.id = p_user
  ), 'none')
$$;

-- A sessão precisa ter nascido de um código enviado ao e-mail. Isso anula o ataque em que alguém
-- pré-cadastra o e-mail de um colega com senha e espera ele confirmar a conta.
create function private.session_proved_email() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select bool_or(m ->> 'method' in ('otp', 'magiclink'))
    from jsonb_array_elements(
      case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end
    ) m
  ), false)
$$;

create type private.member as (
  user_id uuid, org_id uuid, roster_id uuid, company_id uuid, branch_id uuid, department_id uuid
);

create function private.current_member() returns private.member
language sql stable security definer set search_path = '' as $$
  select row(u.id, u.org_id, r.id, r.company_id, r.branch_id, r.department_id)::private.member
  from public.users u
  join public.employee_roster r on r.id = u.roster_id
  where u.id = auth.uid()
    and private.session_proved_email()
    and private.access_state(u.id) = 'active'
$$;

create function private.current_org() returns uuid
language sql stable security definer set search_path = '' as $$
  select (private.current_member()).org_id
$$;

-- p_company nulo exige a permissão em toda a organização.
create function private.has_permission(p_permission text, p_company uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from private.current_member() m
    join public.user_roles ur on ur.user_id = m.user_id and ur.org_id = m.org_id
    join public.role_permissions rp on rp.role_id = ur.role_id and rp.permission_key = p_permission
    where ur.company_id is null or ur.company_id = p_company
  )
$$;

-- Empresas da própria organização em que o usuário possui a permissão.
create function private.permitted_companies(p_permission text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct c.id), '{}')
  from private.current_member() m
  join public.user_roles ur on ur.user_id = m.user_id and ur.org_id = m.org_id
  join public.role_permissions rp on rp.role_id = ur.role_id and rp.permission_key = p_permission
  join public.companies c on c.org_id = m.org_id and (ur.company_id is null or ur.company_id = c.id)
$$;

-- RLS: negar por padrão, conceder apenas leitura. Toda escrita passa por RPC.
do $$
declare t text;
begin
  foreach t in array array['organizations','companies','branches','departments','allowed_domains',
    'employee_roster','users','profiles','permissions','roles','role_permissions','user_roles',
    'terms_versions','terms_acceptances','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
alter table private.initial_grants enable row level security;
revoke all on private.initial_grants from public, anon, authenticated;

create policy organizations_read on public.organizations for select to authenticated
  using (id = (select private.current_org()));
create policy companies_read on public.companies for select to authenticated
  using (org_id = (select private.current_org()));
create policy branches_read on public.branches for select to authenticated
  using (org_id = (select private.current_org()));
create policy departments_read on public.departments for select to authenticated
  using (org_id = (select private.current_org()));

create policy domains_read on public.allowed_domains for select to authenticated
  using (
    org_id = (select private.current_org())
    and ((select private.has_permission('domains.manage'))
      or company_id = any ((select private.permitted_companies('domains.manage'))::uuid[]))
  );

create policy roster_read on public.employee_roster for select to authenticated
  using (
    org_id = (select private.current_org())
    and (id = (select (private.current_member()).roster_id)
      or company_id = any ((select private.permitted_companies('members.read'))::uuid[]))
  );

create policy users_read on public.users for select to authenticated
  using (
    org_id = (select private.current_org())
    and (id = (select auth.uid())
      or (select private.has_permission('members.read'))
      or roster_id in (
        select r.id from public.employee_roster r
        where r.company_id = any ((select private.permitted_companies('members.read'))::uuid[]))
      or (roster_id is null
        and requested_company_id = any ((select private.permitted_companies('members.read'))::uuid[])))
  );

-- A leitura entre colegas chega na Fase 2, junto das preferências de privacidade.
create policy profiles_read on public.profiles for select to authenticated
  using (org_id = (select private.current_org()) and user_id = (select auth.uid()));

create policy permissions_read on public.permissions for select to authenticated
  using ((select private.current_org()) is not null);
create policy roles_read on public.roles for select to authenticated
  using ((select private.current_org()) is not null
    and (org_id is null or org_id = (select private.current_org())));
create policy role_permissions_read on public.role_permissions for select to authenticated
  using (exists (select 1 from public.roles r where r.id = role_id));

create policy user_roles_read on public.user_roles for select to authenticated
  using (
    org_id = (select private.current_org())
    and (user_id = (select auth.uid())
      or (select private.has_permission('roles.assign'))
      or company_id = any ((select private.permitted_companies('roles.assign'))::uuid[]))
  );

create policy terms_read on public.terms_versions for select to authenticated
  using (org_id = (select private.current_org()));
create policy acceptances_read on public.terms_acceptances for select to authenticated
  using (org_id = (select private.current_org()) and user_id = (select auth.uid()));

create policy audit_read on public.audit_logs for select to authenticated
  using (
    org_id = (select private.current_org())
    and ((select private.has_permission('audit.read'))
      or company_id = any ((select private.permitted_companies('audit.read'))::uuid[]))
  );

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.current_member(), private.current_org(),
  private.has_permission(text, uuid), private.permitted_companies(text)
to authenticated;
