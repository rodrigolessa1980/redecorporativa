-- FLOW Connect · Fase 1 · Operações administrativas e desligamento.
-- Toda operação: valida o vínculo atual, a permissão no escopo certo, a segunda etapa (aal2),
-- o objeto dentro da própria organização e registra auditoria na mesma transação.

create function private.require_admin(p_permission text, p_company uuid default null) returns private.member
language plpgsql stable security definer set search_path = '' as $$
declare m private.member := private.current_member();
begin
  if m.user_id is null or not private.has_permission(p_permission, p_company) then
    perform private.fail('FORBIDDEN');
  end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then perform private.fail('MFA_REQUIRED'); end if;
  return m;
end $$;

-- Impede que alguém com menos poder altere quem tem mais: exige todas as permissões do alvo, no mesmo escopo.
create function private.covers_user(p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = p_target and not private.has_permission(rp.permission_key, ur.company_id)
  )
$$;

create function private.covers_role(p_role uuid, p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.role_permissions rp
    where rp.role_id = p_role and not private.has_permission(rp.permission_key, p_company)
  )
$$;

-- Serializa mudanças que afetam quem administra a organização.
create function private.lock_org(p_org uuid) returns void
language sql security definer set search_path = '' as $$
  select 1 from public.organizations where id = p_org for update
$$;

create function private.ensure_admin_remains(p_org uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.user_roles ur
    join public.role_permissions rp on rp.role_id = ur.role_id and rp.permission_key = 'roles.assign'
    where ur.org_id = p_org and ur.company_id is null
      and private.access_state(ur.user_id) in ('active', 'terms')
  ) then
    perform private.fail('LAST_ADMIN');
  end if;
end $$;

-- Organização e estrutura ---------------------------------------------------

create function public.admin_save_organization(p_name text, p_timezone text) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_admin('org.manage');
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    perform private.fail('INVALID_INPUT');
  end if;
  update public.organizations set name = btrim(p_name), timezone = p_timezone where id = m.org_id;
  perform private.audit(m.org_id, 'organization.updated', 'organization', m.org_id, btrim(p_name));
end $$;

create function public.admin_save_company(p_id uuid, p_name text, p_status public.entity_status) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member; v_id uuid;
begin
  m := private.require_admin('structure.manage', p_id);
  perform private.lock_org(m.org_id);
  if p_id is null then
    insert into public.companies (org_id, name, status) values (m.org_id, btrim(p_name), p_status) returning id into v_id;
  else
    update public.companies set name = btrim(p_name), status = p_status
    where id = p_id and org_id = m.org_id returning id into v_id;
    if v_id is null then perform private.fail('NOT_FOUND'); end if;
    perform private.ensure_admin_remains(m.org_id);
  end if;
  perform private.audit(m.org_id, case when p_id is null then 'company.created' else 'company.updated' end,
    'company', v_id, btrim(p_name), v_id, jsonb_build_object('status', p_status));
  return v_id;
end $$;

create function public.admin_save_branch(
  p_id uuid, p_company uuid, p_name text, p_city text, p_state text, p_status public.entity_status
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member; v_id uuid;
begin
  if p_company is null then perform private.fail('INVALID_INPUT'); end if;
  m := private.require_admin('structure.manage', p_company);
  if p_id is null then
    insert into public.branches (org_id, company_id, name, city, state, status)
    values (m.org_id, p_company, btrim(p_name), nullif(btrim(p_city), ''), nullif(upper(btrim(p_state)), ''), p_status)
    returning id into v_id;
  else
    update public.branches set name = btrim(p_name), city = nullif(btrim(p_city), ''),
      state = nullif(upper(btrim(p_state)), ''), status = p_status
    where id = p_id and company_id = p_company and org_id = m.org_id returning id into v_id;
    if v_id is null then perform private.fail('NOT_FOUND'); end if;
  end if;
  perform private.audit(m.org_id, case when p_id is null then 'branch.created' else 'branch.updated' end,
    'branch', v_id, btrim(p_name), p_company, jsonb_build_object('status', p_status));
  return v_id;
end $$;

create function public.admin_save_department(
  p_id uuid, p_company uuid, p_branch uuid, p_name text, p_status public.entity_status
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member; v_id uuid;
begin
  if p_company is null then perform private.fail('INVALID_INPUT'); end if;
  m := private.require_admin('structure.manage', p_company);
  if p_id is null then
    insert into public.departments (org_id, company_id, branch_id, name, status)
    values (m.org_id, p_company, p_branch, btrim(p_name), p_status) returning id into v_id;
  else
    update public.departments set name = btrim(p_name), branch_id = p_branch, status = p_status
    where id = p_id and company_id = p_company and org_id = m.org_id returning id into v_id;
    if v_id is null then perform private.fail('NOT_FOUND'); end if;
  end if;
  perform private.audit(m.org_id, case when p_id is null then 'department.created' else 'department.updated' end,
    'department', v_id, btrim(p_name), p_company, jsonb_build_object('status', p_status));
  return v_id;
end $$;

-- Domínios ------------------------------------------------------------------

create function public.configure_domain(p_domain text, p_company uuid, p_status public.entity_status) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m private.member;
  v_domain text := lower(btrim(p_domain));
  v_row public.allowed_domains;
begin
  m := private.require_admin('domains.manage', p_company);
  if private.email_domain('a@' || v_domain) is distinct from v_domain then perform private.fail('INVALID_DOMAIN'); end if;
  -- Provedores abertos a qualquer pessoa anulariam o cadastro fechado.
  if v_domain in ('gmail.com', 'googlemail.com', 'outlook.com', 'outlook.com.br', 'hotmail.com', 'hotmail.com.br',
    'live.com', 'msn.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'me.com', 'aol.com', 'proton.me',
    'protonmail.com', 'gmx.com', 'zoho.com', 'bol.com.br', 'uol.com.br', 'terra.com.br', 'ig.com.br') then
    perform private.fail('PUBLIC_DOMAIN');
  end if;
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

-- Lista oficial de colaboradores --------------------------------------------

create function public.admin_save_roster(
  p_id uuid, p_company uuid, p_branch uuid, p_department uuid, p_email text, p_registration text,
  p_full_name text, p_job_title text, p_hired_on date, p_source text default 'manual'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m private.member;
  v_email text := lower(btrim(p_email));
  v_old public.employee_roster;
  v_user uuid;
  v_id uuid;
begin
  if p_company is null or p_source not in ('manual', 'import') then perform private.fail('INVALID_INPUT'); end if;
  m := private.require_admin('members.manage', p_company);
  if not exists (select 1 from public.allowed_domains
                 where org_id = m.org_id and domain = private.email_domain(v_email)) then
    perform private.fail('DOMAIN_NOT_ALLOWED');
  end if;

  if p_id is not null then
    select * into v_old from public.employee_roster where id = p_id and org_id = m.org_id for update;
    if v_old.id is null then perform private.fail('NOT_FOUND'); end if;
    perform private.require_admin('members.manage', v_old.company_id);
    -- Trocar o e-mail antes da ativação transferiria a concessão do primeiro administrador.
    if exists (select 1 from private.initial_grants where roster_id = p_id) then perform private.fail('FORBIDDEN'); end if;
    select id into v_user from public.users where roster_id = p_id;
    if v_user is not null then
      if not private.covers_user(v_user) then perform private.fail('FORBIDDEN'); end if;
      if v_old.work_email <> v_email then perform private.fail('EMAIL_LINKED'); end if;
    end if;
    update public.employee_roster set company_id = p_company, branch_id = p_branch, department_id = p_department,
      work_email = v_email, registration_number = nullif(btrim(p_registration), ''), full_name = btrim(p_full_name),
      job_title = nullif(btrim(p_job_title), ''), hired_on = p_hired_on
    where id = p_id returning id into v_id;
  else
    insert into public.employee_roster (org_id, company_id, branch_id, department_id, work_email,
      registration_number, full_name, job_title, hired_on, source)
    values (m.org_id, p_company, p_branch, p_department, v_email, nullif(btrim(p_registration), ''),
      btrim(p_full_name), nullif(btrim(p_job_title), ''), p_hired_on, p_source)
    returning id into v_id;
  end if;
  perform private.audit(m.org_id, case when p_id is null then 'roster.created' else 'roster.updated' end,
    'roster', v_id, v_email, p_company,
    jsonb_build_object('source', case when p_id is null then p_source end));
  return v_id;
end $$;

-- Importa até 500 linhas de uma empresa. É tudo ou nada: qualquer erro desfaz o lote e informa a linha.
-- Quem não aparece no arquivo permanece como está; desligamento é sempre uma ação explícita.
create function public.admin_import_roster(p_company uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m private.member := private.require_admin('members.manage', p_company);
  v_row jsonb; v_line int := 0; v_created int := 0; v_updated int := 0;
  v_branch uuid; v_dept uuid; v_id uuid;
begin
  if p_company is null or jsonb_typeof(p_rows) is distinct from 'array'
     or jsonb_array_length(p_rows) not between 1 and 500 then perform private.fail('INVALID_INPUT'); end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_line := v_line + 1;
    begin
      v_branch := null; v_dept := null; v_id := null;
      if nullif(btrim(v_row ->> 'branch'), '') is not null then
        select id into v_branch from public.branches
        where company_id = p_company and org_id = m.org_id and lower(name) = lower(btrim(v_row ->> 'branch'));
        if v_branch is null then perform private.fail('BRANCH_NOT_FOUND'); end if;
      end if;
      if nullif(btrim(v_row ->> 'department'), '') is not null then
        select id into v_dept from public.departments
        where company_id = p_company and org_id = m.org_id and lower(name) = lower(btrim(v_row ->> 'department'))
          and (branch_id is null or branch_id = v_branch)
        order by branch_id nulls last limit 1;
        if v_dept is null then perform private.fail('DEPARTMENT_NOT_FOUND'); end if;
      end if;
      select id into v_id from public.employee_roster
      where org_id = m.org_id and work_email = lower(btrim(v_row ->> 'email'));
      perform public.admin_save_roster(v_id, p_company, v_branch, v_dept, v_row ->> 'email',
        v_row ->> 'registration', v_row ->> 'name', v_row ->> 'job_title',
        nullif(btrim(v_row ->> 'hired_on'), '')::date, 'import');
      if v_id is null then v_created := v_created + 1; else v_updated := v_updated + 1; end if;
    exception when others then
      raise exception using errcode = 'P0001', message = 'IMPORT_ROW',
        detail = jsonb_build_object('line', v_line, 'code',
          case when sqlstate = 'P0001' then sqlerrm when sqlstate = '23505' then 'DUPLICATE' else 'INVALID_INPUT' end)::text;
    end;
  end loop;
  return jsonb_build_object('created', v_created, 'updated', v_updated);
end $$;

-- Situação das contas -------------------------------------------------------

-- Suspender e desligar têm efeito imediato: o vínculo muda, as sessões são apagadas e
-- qualquer JWT já emitido deixa de passar por current_member na próxima consulta.
create function public.admin_set_membership(p_user uuid, p_status public.member_status, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m private.member;
  v_user public.users;
  v_company uuid;
begin
  m := private.current_member();
  if m.user_id is null then perform private.fail('FORBIDDEN'); end if;
  perform private.lock_org(m.org_id);
  select * into v_user from public.users where id = p_user and org_id = m.org_id for update;
  select coalesce((select company_id from public.employee_roster where id = v_user.roster_id),
                  v_user.requested_company_id) into v_company;
  perform private.require_admin('members.manage', v_company);
  if v_user.id is null then perform private.fail('NOT_FOUND'); end if;
  if p_user = m.user_id then perform private.fail('SELF_CHANGE'); end if;
  if not private.covers_user(p_user) then perform private.fail('FORBIDDEN'); end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then perform private.fail('REASON_REQUIRED'); end if;
  if p_status = v_user.status then return; end if;
  if p_status = 'pending' or (p_status = 'active' and v_user.roster_id is null)
     or (p_status = 'suspended' and v_user.status <> 'active') then
    perform private.fail('INVALID_STATE');
  end if;

  update public.users set status = p_status, status_changed_at = now() where id = p_user;
  if p_status = 'terminated' then
    update public.employee_roster set status = 'inactive' where id = v_user.roster_id;
    delete from public.user_roles where user_id = p_user;
  elsif p_status = 'active' then
    perform private.link_account(p_user, v_user.roster_id);
    update public.employee_roster set status = 'active' where id = v_user.roster_id;
  end if;
  if p_status <> 'active' then delete from auth.sessions where user_id = p_user; end if;

  perform private.ensure_admin_remains(m.org_id);
  perform private.audit(m.org_id, 'member.' || p_status::text, 'user', p_user, v_user.email, v_company,
    jsonb_build_object('from', v_user.status, 'reason', btrim(p_reason)));
end $$;

-- Aprovação administrativa documentada de quem não estava na lista oficial.
create function public.admin_approve_membership(
  p_user uuid, p_company uuid, p_branch uuid, p_department uuid, p_registration text,
  p_full_name text, p_job_title text, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m private.member;
  v_user public.users;
  v_roster uuid;
begin
  if p_company is null then perform private.fail('INVALID_INPUT'); end if;
  m := private.require_admin('members.manage', p_company);
  select * into v_user from public.users where id = p_user and org_id = m.org_id for update;
  if v_user.id is null then perform private.fail('NOT_FOUND'); end if;
  perform private.require_admin('members.manage', v_user.requested_company_id);
  if v_user.status <> 'pending' then perform private.fail('INVALID_STATE'); end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then perform private.fail('REASON_REQUIRED'); end if;
  if exists (select 1 from public.employee_roster where work_email = v_user.email) then
    perform private.fail('ROSTER_EXISTS');
  end if;
  insert into public.employee_roster (org_id, company_id, branch_id, department_id, work_email,
    registration_number, full_name, job_title, source)
  values (m.org_id, p_company, p_branch, p_department, v_user.email, nullif(btrim(p_registration), ''),
    btrim(p_full_name), nullif(btrim(p_job_title), ''), 'approval')
  returning id into v_roster;
  perform private.link_account(p_user, v_roster);
  perform private.audit(m.org_id, 'member.approved', 'user', p_user, v_user.email, p_company,
    jsonb_build_object('reason', btrim(p_reason)));
end $$;

-- Ativa ou inativa uma linha da lista oficial. Com conta vinculada, segue o fluxo completo de desligamento.
create function public.admin_set_roster_status(p_roster uuid, p_status public.entity_status, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m private.member := private.current_member();
  v_roster public.employee_roster;
  v_user uuid;
begin
  select * into v_roster from public.employee_roster where id = p_roster and org_id = m.org_id for update;
  perform private.require_admin('members.manage', v_roster.company_id);
  if v_roster.id is null then perform private.fail('NOT_FOUND'); end if;
  if exists (select 1 from private.initial_grants where roster_id = p_roster) then perform private.fail('FORBIDDEN'); end if;
  select id into v_user from public.users where roster_id = p_roster;
  if v_user is not null then
    perform public.admin_set_membership(v_user,
      case p_status when 'active' then 'active'::public.member_status else 'terminated' end, p_reason);
    return;
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then perform private.fail('REASON_REQUIRED'); end if;
  update public.employee_roster set status = p_status where id = p_roster;
  perform private.audit(m.org_id, 'roster.' || p_status::text, 'roster', p_roster, v_roster.work_email,
    v_roster.company_id, jsonb_build_object('reason', btrim(p_reason)));
end $$;

-- Papéis --------------------------------------------------------------------

create function public.assign_role(p_user uuid, p_role uuid, p_company uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member; v_role public.roles; v_user public.users;
begin
  m := private.require_admin('roles.assign', p_company);
  perform private.lock_org(m.org_id);
  select * into v_user from public.users where id = p_user and org_id = m.org_id and status = 'active';
  select * into v_role from public.roles where id = p_role and (org_id is null or org_id = m.org_id);
  if v_user.id is null or v_role.id is null then perform private.fail('NOT_FOUND'); end if;
  if p_user = m.user_id then perform private.fail('SELF_CHANGE'); end if;
  if not private.covers_role(p_role, p_company) then perform private.fail('FORBIDDEN'); end if;
  insert into public.user_roles (org_id, user_id, role_id, company_id, granted_by)
  values (m.org_id, p_user, p_role, p_company, m.user_id) on conflict do nothing;
  if found then
    perform private.audit(m.org_id, 'role.assigned', 'user', p_user, v_user.email, p_company,
      jsonb_build_object('role', v_role.name));
  end if;
end $$;

create function public.revoke_role(p_assignment uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.current_member(); v_row public.user_roles; v_role public.roles;
begin
  if m.user_id is null then perform private.fail('FORBIDDEN'); end if;
  perform private.lock_org(m.org_id);
  select * into v_row from public.user_roles where id = p_assignment and org_id = m.org_id for update;
  perform private.require_admin('roles.assign', v_row.company_id);
  if v_row.id is null then perform private.fail('NOT_FOUND'); end if;
  if v_row.user_id = m.user_id then perform private.fail('SELF_CHANGE'); end if;
  if not private.covers_role(v_row.role_id, v_row.company_id) then perform private.fail('FORBIDDEN'); end if;
  select * into v_role from public.roles where id = v_row.role_id;
  if v_role.org_id is null and v_role.key = 'colaborador' then perform private.fail('INVALID_STATE'); end if;
  delete from public.user_roles where id = p_assignment;
  perform private.ensure_admin_remains(m.org_id);
  perform private.audit(m.org_id, 'role.revoked', 'user', v_row.user_id,
    (select email from public.users where id = v_row.user_id), v_row.company_id,
    jsonb_build_object('role', v_role.name));
end $$;

-- Cria ou altera um papel personalizado. Ninguém concede, nem mexe em, permissão que não possui.
create function public.save_role(p_id uuid, p_name text, p_description text, p_permissions text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m private.member := private.require_admin('roles.manage');
  v_id uuid;
  v_key text := btrim(regexp_replace(lower(translate(p_name,
    'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ', 'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC')),
    '[^a-z0-9]+', '_', 'g'), '_');
begin
  perform private.lock_org(m.org_id);
  if exists (select 1 from unnest(coalesce(p_permissions, '{}')) k
             where k is null or not private.has_permission(k)) then
    perform private.fail('FORBIDDEN');
  end if;
  if p_id is null then
    if exists (select 1 from public.roles where org_id is null and key = v_key) then perform private.fail('DUPLICATE'); end if;
    insert into public.roles (org_id, key, name, description)
    values (m.org_id, v_key, btrim(p_name), nullif(btrim(p_description), '')) returning id into v_id;
  else
    if not private.covers_role(p_id, null) then perform private.fail('FORBIDDEN'); end if;
    update public.roles set name = btrim(p_name), description = nullif(btrim(p_description), '')
    where id = p_id and org_id = m.org_id returning id into v_id;
    if v_id is null then perform private.fail('NOT_FOUND'); end if;
    delete from public.role_permissions where role_id = v_id;
  end if;
  insert into public.role_permissions (role_id, permission_key)
  select distinct v_id, k from unnest(coalesce(p_permissions, '{}')) k;
  perform private.ensure_admin_remains(m.org_id);
  perform private.audit(m.org_id, case when p_id is null then 'role.created' else 'role.updated' end,
    'role', v_id, btrim(p_name), null, jsonb_build_object('permissions', to_jsonb(p_permissions)));
  return v_id;
end $$;

-- Termos e indicadores ------------------------------------------------------

-- Uma nova versão passa a ser exigida de todos no próximo acesso, inclusive de quem publicou.
create function public.publish_terms(p_kind public.terms_kind, p_title text, p_body text) returns integer
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_admin('terms.manage'); v_version int; v_id uuid;
begin
  perform private.lock_org(m.org_id);
  select coalesce(max(version), 0) + 1 into v_version from public.terms_versions
  where org_id = m.org_id and kind = p_kind;
  insert into public.terms_versions (org_id, kind, version, title, body, published_by)
  values (m.org_id, p_kind, v_version, btrim(p_title), btrim(p_body), m.user_id) returning id into v_id;
  perform private.audit(m.org_id, 'terms.published', 'terms', v_id, btrim(p_title), null,
    jsonb_build_object('kind', p_kind, 'version', v_version));
  return v_version;
end $$;

create function public.admin_metrics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m private.member := private.current_member(); v_companies uuid[] := private.permitted_companies('metrics.read');
begin
  if m.user_id is null or cardinality(v_companies) = 0 then perform private.fail('FORBIDDEN'); end if;
  return (
    with r as (
      select r.id, r.status, r.company_id, u.status as account
      from public.employee_roster r left join public.users u on u.roster_id = r.id
      where r.org_id = m.org_id and r.company_id = any (v_companies)
    )
    select jsonb_build_object(
      'companies', (select count(*) from public.companies where id = any (v_companies) and status = 'active'),
      'roster_active', (select count(*) from r where status = 'active'),
      'accounts_active', (select count(*) from r where status = 'active' and account = 'active'),
      'accounts_suspended', (select count(*) from r where account = 'suspended'),
      'accounts_terminated', (select count(*) from r where account = 'terminated'),
      'accounts_pending', (select count(*) from public.users u where u.org_id = m.org_id and u.status = 'pending'
        and (private.has_permission('metrics.read') or u.requested_company_id = any (v_companies))),
      'by_company', (select coalesce(jsonb_agg(x order by x.roster desc, x.name), '[]') from (
        select c.name, count(r.id) filter (where r.status = 'active') as roster,
               count(r.id) filter (where r.status = 'active' and r.account = 'active') as active
        from public.companies c left join r on r.company_id = c.id
        where c.id = any (v_companies) and c.status = 'active' group by c.id) x)
    )
  );
end $$;

-- Preparação de uma organização. Só quem opera o banco executa; não fica exposta na API.
create function private.bootstrap_organization(
  p_name text, p_slug text, p_company text, p_domain text, p_admin_email text, p_admin_name text,
  p_terms text, p_privacy text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_company uuid; v_roster uuid; v_email text := lower(btrim(p_admin_email));
begin
  if private.email_domain(v_email) is distinct from lower(btrim(p_domain)) then perform private.fail('INVALID_DOMAIN'); end if;
  insert into public.organizations (name, slug) values (p_name, p_slug) returning id into v_org;
  insert into public.companies (org_id, name) values (v_org, p_company) returning id into v_company;
  insert into public.allowed_domains (org_id, company_id, domain) values (v_org, v_company, lower(btrim(p_domain)));
  insert into public.employee_roster (org_id, company_id, work_email, full_name, source)
  values (v_org, v_company, v_email, p_admin_name, 'bootstrap') returning id into v_roster;
  insert into private.initial_grants (roster_id, role_id)
  select v_roster, id from public.roles where org_id is null and key = 'administrador';
  insert into public.terms_versions (org_id, kind, version, title, body) values
    (v_org, 'terms_of_use', 1, 'Termos de utilização', p_terms),
    (v_org, 'privacy_policy', 1, 'Política de privacidade', p_privacy);
  perform private.audit(v_org, 'organization.created', 'organization', v_org, p_name);
  return v_org;
end $$;

revoke execute on all functions in schema private from public, anon;
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.admin_save_organization(text, text),
  public.admin_save_company(uuid, text, public.entity_status),
  public.admin_save_branch(uuid, uuid, text, text, text, public.entity_status),
  public.admin_save_department(uuid, uuid, uuid, text, public.entity_status),
  public.configure_domain(text, uuid, public.entity_status),
  public.admin_save_roster(uuid, uuid, uuid, uuid, text, text, text, text, date, text),
  public.admin_import_roster(uuid, jsonb),
  public.admin_set_membership(uuid, public.member_status, text),
  public.admin_approve_membership(uuid, uuid, uuid, uuid, text, text, text, text),
  public.admin_set_roster_status(uuid, public.entity_status, text),
  public.assign_role(uuid, uuid, uuid),
  public.revoke_role(uuid),
  public.save_role(uuid, text, text, text[]),
  public.publish_terms(public.terms_kind, text, text),
  public.admin_metrics()
to authenticated;
