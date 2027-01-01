-- FLOW Connect · Fase 1 · Cadastro por domínio, ativação do vínculo, termos e perfil mínimo.
-- Erros de regra usam o código P0001 e uma chave estável em maiúsculas, traduzida na aplicação.

create function private.fail(p_code text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = p_code;
end $$;

create function private.audit(
  p_org uuid, p_action text, p_target_type text, p_target_id uuid, p_target_label text,
  p_company uuid default null, p_details jsonb default '{}'::jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs
    (org_id, company_id, actor_id, actor_label, action, target_type, target_id, target_label, details)
  values (
    p_org, p_company, auth.uid(),
    coalesce((select email from public.users where id = auth.uid()), 'sistema'),
    p_action, p_target_type, p_target_id, p_target_label, jsonb_strip_nulls(coalesce(p_details, '{}'))
  )
$$;

-- Hook "Before User Created": recusa qualquer conta fora de um domínio ativo, por igualdade exata.
create function private.before_user_created(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_domain text := private.email_domain(event -> 'user' ->> 'email');
begin
  if v_domain is not null and exists (
    select 1
    from public.allowed_domains d
    join public.organizations o on o.id = d.org_id and o.status = 'active'
    left join public.companies c on c.id = d.company_id
    where d.domain = v_domain and d.status = 'active' and coalesce(c.status, 'active') = 'active'
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'DOMAIN_NOT_ALLOWED'));
end $$;

-- Situação de acesso do próprio usuário. Decide para qual etapa a aplicação o leva.
create function public.my_access_state() returns jsonb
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
    'request_sent', v_user.requested_name is not null
  );
end $$;

-- Idempotente. Cria a conta como pendente e só ativa se houver vínculo ativo na lista oficial.
-- Nunca altera contas suspensas ou desligadas.
create function public.activate_membership() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_domain public.allowed_domains;
  v_user public.users;
  v_roster public.employee_roster;
begin
  if auth.uid() is null or not private.session_proved_email() then
    perform private.fail('NOT_AUTHENTICATED');
  end if;

  select lower(email) into v_email from auth.users
  where id = auth.uid() and email_confirmed_at is not null and deleted_at is null;

  select d.* into v_domain from public.allowed_domains d
  join public.organizations o on o.id = d.org_id and o.status = 'active'
  where d.domain = private.email_domain(v_email) and d.status = 'active';
  if v_domain.id is null then return public.my_access_state(); end if;

  insert into public.users (id, org_id, email, requested_company_id)
  values (auth.uid(), v_domain.org_id, v_email, v_domain.company_id)
  on conflict do nothing;

  select * into v_user from public.users where id = auth.uid() for update;
  if v_user.status = 'pending' and v_user.email = v_email then
    select r.* into v_roster from public.employee_roster r
    join public.companies c on c.id = r.company_id and c.status = 'active'
    where r.org_id = v_user.org_id and r.work_email = v_email and r.status = 'active'
    for update of r;
    if v_roster.id is not null then
      perform private.link_account(v_user.id, v_roster.id);
      perform private.audit(v_user.org_id, 'member.activated', 'user', v_user.id, v_email, v_roster.company_id,
                            jsonb_build_object('source', v_roster.source));
    end if;
  end if;
  return public.my_access_state();
end $$;

-- Liga a conta à lista oficial, ativa e concede o papel padrão.
create function private.link_account(p_user uuid, p_roster uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  update public.users set roster_id = p_roster, status = 'active', status_changed_at = now()
  where id = p_user returning org_id into v_org;

  insert into public.user_roles (org_id, user_id, role_id)
  select v_org, p_user, id from public.roles where org_id is null and key = 'colaborador'
  on conflict do nothing;

  with g as (delete from private.initial_grants where roster_id = p_roster returning role_id)
  insert into public.user_roles (org_id, user_id, role_id)
  select v_org, p_user, role_id from g on conflict do nothing;
end $$;

-- Quem não está na lista oficial envia nome e matrícula para análise. Não concede acesso algum.
create function public.submit_membership_request(p_full_name text, p_registration text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.session_proved_email() or private.access_state(auth.uid()) <> 'pending' then
    perform private.fail('INVALID_STATE');
  end if;
  update public.users
  set requested_name = btrim(p_full_name), requested_registration = nullif(btrim(p_registration), '')
  where id = auth.uid();
end $$;

-- Termos vigentes que faltam aceitar. Disponível antes do acesso, pois é parte do cadastro.
create function public.my_pending_terms() returns table (id uuid, kind public.terms_kind, version int, title text, body text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.kind, t.version, t.title, t.body
  from (
    select distinct on (tv.kind) tv.* from public.terms_versions tv
    join public.users u on u.id = auth.uid() and u.org_id = tv.org_id
    where private.session_proved_email() and private.access_state(auth.uid()) = 'terms'
    order by tv.kind, tv.version desc
  ) t
  where not exists (
    select 1 from public.terms_acceptances a where a.terms_id = t.id and a.user_id = auth.uid())
  order by t.kind
$$;

-- O cliente informa exatamente os documentos que leu. Uma versão trocada no meio do caminho é recusada.
create function public.accept_terms(p_terms uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_pending uuid[];
begin
  if not private.session_proved_email() or private.access_state(auth.uid()) not in ('terms', 'active') then
    perform private.fail('INVALID_STATE');
  end if;
  select coalesce(array_agg(t.id), '{}') into v_pending from public.my_pending_terms() t;
  if not (v_pending <@ coalesce(p_terms, '{}')) then perform private.fail('TERMS_CHANGED'); end if;

  insert into public.terms_acceptances (org_id, user_id, terms_id)
  select u.org_id, u.id, x from public.users u cross join unnest(v_pending) x where u.id = auth.uid()
  on conflict do nothing;
  return public.my_access_state();
end $$;

create function public.save_my_profile(p_display_name text, p_nickname text, p_bio text) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.current_member();
begin
  if m.user_id is null then perform private.fail('FORBIDDEN'); end if;
  insert into public.profiles (user_id, org_id, display_name, nickname, bio, completed_at)
  values (m.user_id, m.org_id, btrim(p_display_name), nullif(btrim(p_nickname), ''), nullif(btrim(p_bio), ''), now())
  on conflict (user_id) do update
    set display_name = excluded.display_name, nickname = excluded.nickname, bio = excluded.bio,
        completed_at = coalesce(public.profiles.completed_at, now());
end $$;

-- Dados da sessão para montar a interface. A interface só reflete; quem decide são RLS e RPCs.
create function public.my_context() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'user_id', m.user_id, 'email', u.email, 'organization', o.name,
    'full_name', r.full_name, 'job_title', r.job_title, 'registration_number', r.registration_number,
    'hired_on', r.hired_on, 'company', c.name, 'branch', b.name, 'department', d.name,
    'display_name', coalesce(p.display_name, r.full_name), 'nickname', p.nickname, 'bio', p.bio,
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'roles', (select coalesce(jsonb_agg(jsonb_build_object('name', ro.name, 'company', co.name) order by ro.name), '[]')
              from public.user_roles ur join public.roles ro on ro.id = ur.role_id
              left join public.companies co on co.id = ur.company_id where ur.user_id = m.user_id),
    'permissions', (select coalesce(jsonb_object_agg(x.permission_key, x.org_wide), '{}') from (
              select rp.permission_key, bool_or(ur.company_id is null) as org_wide
              from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id
              where ur.user_id = m.user_id group by 1) x)
  )
  from private.current_member() m
  join public.users u on u.id = m.user_id
  join public.organizations o on o.id = m.org_id
  join public.employee_roster r on r.id = m.roster_id
  join public.companies c on c.id = r.company_id
  left join public.branches b on b.id = r.branch_id
  left join public.departments d on d.id = r.department_id
  left join public.profiles p on p.user_id = m.user_id
$$;

revoke execute on all functions in schema private from public, anon;
revoke execute on all functions in schema public from public, anon;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
grant execute on function
  public.my_access_state(), public.activate_membership(), public.submit_membership_request(text, text),
  public.my_pending_terms(), public.accept_terms(uuid[]), public.save_my_profile(text, text, text),
  public.my_context()
to authenticated;
