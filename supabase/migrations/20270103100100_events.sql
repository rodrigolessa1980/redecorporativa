-- FLOW Connect · Fase 2 · Eventos simples: agenda, vagas, lista de espera, comentários e cancelamento.

insert into public.permissions (key, label, description) values
  ('events.manage', 'Organizar eventos oficiais', 'Criar, alterar e cancelar eventos em nome da empresa ou da organização.');
insert into public.role_permissions (role_id, permission_key)
select id, 'events.manage' from public.roles where org_id is null and key in ('rh', 'administrador');
update public.roles set description = 'Gerencia vínculos e eventos oficiais dentro do seu escopo.' where org_id is null and key = 'rh';

create table public.events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  organizer_id uuid not null,
  -- Onde quem criou estava. Mudar de setor depois não abre o evento a outras pessoas.
  company_id uuid not null,
  branch_id uuid,
  department_id uuid,
  community_id uuid,
  official boolean not null default false,
  title text not null check (char_length(title) between 3 and 90),
  description text not null check (char_length(description) between 10 and 3000),
  category public.community_category not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Um nome por horário praticado no Brasil. Outro país entra por uma nova migration.
  timezone text not null check (timezone in ('America/Sao_Paulo', 'America/Manaus', 'America/Rio_Branco', 'America/Noronha')),
  location text not null check (char_length(location) between 2 and 200),
  capacity integer check (capacity between 1 and 10000),
  rules text check (char_length(rules) <= 2000),
  cover_path text,
  audience public.audience not null check (audience <> 'only_me'),
  status public.event_status not null default 'draft',
  cancel_reason text check (char_length(cancel_reason) <= 500),
  -- Última mudança de horário ou local. Quem respondeu antes dela é avisado na tela.
  rescheduled_at timestamptz,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  unique (organizer_id, request_id),
  check (ends_at > starts_at),
  check ((audience = 'community') = (community_id is not null)),
  check (not official or audience in ('organization', 'company', 'branch', 'department')),
  check ((status = 'cancelled') = (cancel_reason is not null) or status = 'removed'),
  foreign key (org_id, organizer_id) references public.users (org_id, id) on delete restrict,
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, community_id) references public.communities (org_id, id) on delete restrict
);
create index events_agenda_idx on public.events (org_id, starts_at, id);
create index events_organizer_idx on public.events (organizer_id);
create index events_community_idx on public.events (community_id, starts_at) where community_id is not null;
create unique index events_cover_key on public.events (cover_path) where cover_path is not null;
create trigger touch_updated_at before update on public.events
  for each row execute function private.touch_updated_at();

create table public.event_participants (
  org_id uuid not null,
  event_id uuid not null,
  user_id uuid not null,
  status public.attendance not null,
  -- Ordem de chegada na fila. Não muda enquanto a pessoa continua nela.
  queued_at timestamptz not null default clock_timestamp(),
  responded_at timestamptz not null default now(),
  promoted_at timestamptz,
  primary key (event_id, user_id),
  foreign key (org_id, event_id) references public.events (org_id, id) on delete cascade,
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);
create index event_participants_user_idx on public.event_participants (user_id);
create index event_participants_queue_idx on public.event_participants (event_id, status, queued_at);

-- O comentário pertence a uma publicação ou a um evento. Respostas, curtidas e denúncias funcionam igual nos dois.
alter table public.comments
  alter column post_id drop not null,
  add column event_id uuid,
  add check (num_nonnulls(post_id, event_id) = 1),
  add unique (event_id, id),
  add foreign key (org_id, event_id) references public.events (org_id, id) on delete cascade,
  add foreign key (event_id, parent_id) references public.comments (event_id, id) on delete cascade;
create index comments_event_idx on public.comments (event_id, created_at) where event_id is not null;

-- Autorização ----------------------------------------------------------------

-- Quem alcança o evento como público. Vale para qualquer pessoa, não só para a da sessão, porque a fila precisa
-- conferir se a próxima ainda pode participar.
create function private.can_view_event(m private.member, e public.events) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    m.user_id is not null and e.org_id = m.org_id and e.status in ('scheduled', 'cancelled')
    and case
      -- Evento oficial é da empresa: não some com o bloqueio nem com a saída de quem o cadastrou.
      when e.official then private.in_audience(m, e.organizer_id, e.audience, e.company_id, e.branch_id, e.department_id)
      when e.community_id is not null then private.can_read_community(m, e.community_id) and not private.is_blocked(m.user_id, e.organizer_id)
      else not private.is_blocked(m.user_id, e.organizer_id)
        and exists (select 1 from private.people p where p.id = e.organizer_id)
        and private.in_audience(m, e.organizer_id, e.audience, e.company_id, e.branch_id, e.department_id)
    end, false)
$$;

-- As duas funções abaixo consultam a permissão de quem está na sessão.
create function private.can_edit_event(m private.member, e public.events) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(m.user_id is not null and e.org_id = m.org_id and e.status <> 'removed' and case
    when e.official then (e.status <> 'draft' or e.organizer_id = m.user_id)
      and private.has_permission('events.manage', case when e.audience = 'organization' then null else e.company_id end)
    else e.organizer_id = m.user_id end, false)
$$;
-- Responsáveis pela comunidade cancelam, mas não reescrevem o evento de outra pessoa.
create function private.can_cancel_event(m private.member, e public.events) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(e.status = 'scheduled' and (private.can_edit_event(m, e) or (e.org_id = m.org_id and exists (
    select 1 from public.community_members cm where cm.community_id = e.community_id and cm.user_id = m.user_id and cm.role = 'admin'))), false)
$$;

-- Única regra de leitura de eventos na sessão: agenda, página, comentários, tabela e capa passam por ela.
create function private.can_open_event(m private.member, e public.events) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_view_event(m, e) or private.can_edit_event(m, e) or private.can_cancel_event(m, e)
$$;
create function private.can_open_event_id(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = p_event and private.can_open_event(private.current_member(), e))
$$;

create function private.require_event(m private.member, p_event uuid) returns public.events
language plpgsql stable security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_event;
  if e.id is null or not private.can_open_event(m, e) then perform private.fail('NOT_FOUND'); end if;
  return e;
end $$;

-- Vagas ----------------------------------------------------------------------

create function private.member_of(p_user uuid) returns private.member
language sql stable security definer set search_path = '' as $$
  select row(p.id, p.org_id, null, p.company_id, p.branch_id, p.department_id)::private.member
  from private.people p where p.id = p_user
$$;

-- Único lugar que ocupa vagas. Quem chama precisa ter travado a linha do evento (for update): assim as respostas
-- a um mesmo evento acontecem uma de cada vez e a soma nunca passa do limite.
-- Primeiro libera o lugar de quem perdeu o acesso, depois chama a fila por ordem de chegada.
create function private.settle_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; v_free int;
begin
  select * into e from public.events where id = p_event;
  if e.status <> 'scheduled' or e.starts_at <= now() then return; end if;
  -- Evento fora do ar por causa de quem organiza ou da comunidade: guarda as respostas para quando voltar.
  if (not e.official and e.community_id is null and not exists (select 1 from private.people where id = e.organizer_id))
     or (e.community_id is not null and not exists (select 1 from public.communities where id = e.community_id and status = 'active')) then
    return;
  end if;
  delete from public.event_participants p
  where p.event_id = e.id and not private.can_view_event(private.member_of(p.user_id), e);
  -- Sem limite, v_free fica nulo e a fila inteira entra.
  select greatest(e.capacity - count(*), case when e.capacity is not null then 0 end) into v_free from public.event_participants where event_id = e.id and status = 'going';
  update public.event_participants p set status = 'going', promoted_at = now()
  where p.event_id = e.id and p.user_id in (
    select w.user_id from public.event_participants w where w.event_id = e.id and w.status = 'waitlist'
    order by w.queued_at, w.user_id limit v_free);
end $$;

-- Quando alguém perde o acesso ou deixa de alcançar eventos, a vaga volta para a fila na mesma transação.
create function private.settle_user(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  for v in
    select e.id from public.events e join public.event_participants p on p.event_id = e.id and p.user_id = p_user
    where e.status = 'scheduled' and e.starts_at > now() order by e.id for update of e
  loop
    perform private.settle_event(v);
  end loop;
end $$;
create function private.release_seats() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  case tg_table_name
    when 'users' then perform private.settle_user(new.id);
    when 'employee_roster' then perform private.settle_user(u.id) from public.users u where u.roster_id = new.id;
    when 'community_members' then perform private.settle_user(old.user_id);
    when 'follows' then perform private.settle_user(x) from unnest(array[old.follower_id, old.followed_id]) x order by x;
    when 'blocks' then perform private.settle_user(x) from unnest(array[new.blocker_id, new.blocked_id]) x order by x;
  end case;
  return null;
end $$;
create trigger users_release_seats after update of status on public.users
  for each row when (old.status = 'active' and new.status <> 'active') execute function private.release_seats();
create trigger roster_release_seats after update of status, company_id, branch_id, department_id on public.employee_roster
  for each row when ((old.status, old.company_id, old.branch_id, old.department_id)
    is distinct from (new.status, new.company_id, new.branch_id, new.department_id)) execute function private.release_seats();
create trigger community_members_release_seats after delete on public.community_members
  for each row execute function private.release_seats();
create trigger follows_release_seats after delete on public.follows
  for each row execute function private.release_seats();
create trigger blocks_release_seats after insert on public.blocks
  for each row execute function private.release_seats();

-- Responde ao convite. Devolve a situação final: quem pede vaga em evento cheio volta como 'waitlist'.
create function public.rsvp_event(p_event uuid, p_status public.attendance) returns public.attendance
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); e public.events; v_old public.attendance; v_new public.attendance;
begin
  if p_status is null or p_status = 'waitlist' then perform private.fail('INVALID_INPUT'); end if;
  perform private.throttle(m.user_id, 'rsvp', 60, '10 minutes');
  select * into e from public.events where id = p_event for update;
  if e.id is null or not private.can_view_event(m, e) then perform private.fail('NOT_FOUND'); end if;
  if e.status <> 'scheduled' or e.starts_at <= now() then perform private.fail('EVENT_CLOSED'); end if;

  select status into v_old from public.event_participants where event_id = e.id and user_id = m.user_id;
  -- Confirmar de novo não perde a vaga nem o lugar na fila. Quem chega entra no fim dela, mesmo com vaga sobrando.
  v_new := case when p_status <> 'going' then p_status when v_old in ('going', 'waitlist') then v_old else 'waitlist' end;
  insert into public.event_participants as p (org_id, event_id, user_id, status) values (m.org_id, e.id, m.user_id, v_new)
  on conflict (event_id, user_id) do update set status = excluded.status, responded_at = now(), promoted_at = null,
    queued_at = case when p.status = excluded.status then p.queued_at else clock_timestamp() end;
  perform private.settle_event(e.id);
  update public.event_participants set promoted_at = null where event_id = e.id and user_id = m.user_id returning status into v_new;
  return v_new;
end $$;

-- Organização ----------------------------------------------------------------

-- Trava o evento para alteração. Evento oficial exige permissão e segunda etapa, como toda ação em nome da empresa.
create function private.lock_event(m private.member, p_event uuid, p_cancel boolean default false) returns public.events
language plpgsql security definer set search_path = '' as $$
declare e public.events;
begin
  select * into e from public.events where id = p_event for update;
  if e.id is null or not private.can_open_event(m, e) then perform private.fail('NOT_FOUND'); end if;
  if not (private.can_edit_event(m, e) or (p_cancel and private.can_cancel_event(m, e))) then perform private.fail('FORBIDDEN'); end if;
  if e.official then perform private.require_admin('events.manage', case when e.audience = 'organization' then null else e.company_id end); end if;
  return e;
end $$;

-- Cria (p_id nulo) ou altera. Data e horas são as do relógio do local; término antes do início vale para o dia seguinte.
-- Devolve a capa que deixou de ser usada, para a aplicação apagar o arquivo.
create function public.save_event(
  p_id uuid, p_request uuid, p_title text, p_description text, p_category public.community_category,
  p_date date, p_start time, p_end time, p_timezone text, p_location text, p_capacity int, p_rules text,
  p_audience public.audience, p_community uuid, p_official boolean, p_cover text, p_publish boolean
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m private.member := private.require_member();
  e public.events;
  v_audience public.audience := case when p_community is null then p_audience else 'community' end;
  v_official boolean := coalesce(p_official, false);
  v_starts timestamptz; v_ends timestamptz; v_cover text; v_live boolean;
begin
  if p_id is not null then
    e := private.lock_event(m, p_id);
    if e.status = 'cancelled' or (e.status = 'scheduled' and e.ends_at <= now()) then perform private.fail('EVENT_CLOSED'); end if;
    v_official := e.official;
  else
    select * into e from public.events where organizer_id = m.user_id and request_id = p_request;
    if e.id is not null then return jsonb_build_object('id', e.id, 'unused', case when p_cover is distinct from e.cover_path then p_cover end); end if;
  end if;
  v_live := e.id is not null and e.status = 'scheduled';

  if p_date is null or p_start is null or p_end is null or p_start = p_end or v_audience is null or v_audience = 'only_me'
     or (p_community is null and v_audience = 'community')
     or (v_audience = 'branch' and coalesce(e.branch_id, m.branch_id) is null)
     or (v_audience = 'department' and coalesce(e.department_id, m.department_id) is null)
     or (v_official and v_audience not in ('organization', 'company', 'branch', 'department'))
     or p_timezone is null or p_timezone not in ('America/Sao_Paulo', 'America/Manaus', 'America/Rio_Branco', 'America/Noronha') then
    perform private.fail('INVALID_INPUT');
  end if;
  v_starts := (p_date + p_start) at time zone p_timezone;
  v_ends := (p_date + p_end + case when p_end < p_start then interval '1 day' else interval '0' end) at time zone p_timezone;
  if v_starts <= now() and (not v_live or v_starts is distinct from e.starts_at) then perform private.fail('EVENT_PAST'); end if;

  if v_official then
    perform private.require_admin('events.manage', case when v_audience = 'organization' then null else coalesce(e.company_id, m.company_id) end);
  end if;
  if p_community is not null and p_community is distinct from e.community_id and not exists (
    select 1 from public.communities c join public.community_members cm on cm.community_id = c.id and cm.user_id = m.user_id
    where c.id = p_community and c.org_id = m.org_id and c.status = 'active') then
    perform private.fail('FORBIDDEN');
  end if;
  -- Depois que alguém respondeu ou comentou, trocar o público exporia essas pessoas ou as tiraria sem aviso.
  if v_live and (v_audience, p_community) is distinct from (e.audience, e.community_id) and (
    exists (select 1 from public.event_participants where event_id = e.id and user_id <> e.organizer_id)
    or exists (select 1 from public.comments where event_id = e.id)) then
    perform private.fail('AUDIENCE_LOCKED');
  end if;
  if v_live and p_capacity < (select count(*) from public.event_participants where event_id = e.id and status = 'going') then
    perform private.fail('CAPACITY_BELOW');
  end if;
  v_cover := nullif(p_cover, '');
  if v_cover is not null and v_cover is distinct from e.cover_path and not exists (
    select 1 from storage.objects where bucket_id = 'events' and name = v_cover and name like m.org_id || '/' || m.user_id || '/%') then
    perform private.fail('INVALID_INPUT');
  end if;

  if p_id is null then
    perform private.throttle(m.user_id, 'event', 20, '1 day');
    insert into public.events (org_id, organizer_id, company_id, branch_id, department_id, community_id, official, title, description, category,
      starts_at, ends_at, timezone, location, capacity, rules, cover_path, audience, status, request_id)
    values (m.org_id, m.user_id, m.company_id, m.branch_id, m.department_id, p_community, v_official, btrim(p_title), btrim(p_description), p_category,
      v_starts, v_ends, p_timezone, btrim(p_location), p_capacity, nullif(btrim(p_rules), ''), v_cover, v_audience,
      case when p_publish then 'scheduled' else 'draft' end::public.event_status, p_request)
    on conflict (organizer_id, request_id) do nothing returning * into e;
    if e.id is null then
      select * into e from public.events where organizer_id = m.user_id and request_id = p_request;
      return jsonb_build_object('id', e.id, 'unused', case when p_cover is distinct from e.cover_path then p_cover end);
    end if;
  else
    update public.events set title = btrim(p_title), description = btrim(p_description), category = p_category,
      starts_at = v_starts, ends_at = v_ends, timezone = p_timezone, location = btrim(p_location), capacity = p_capacity,
      rules = nullif(btrim(p_rules), ''), cover_path = v_cover, audience = v_audience, community_id = p_community,
      status = case when v_live or p_publish then 'scheduled' else 'draft' end::public.event_status,
      rescheduled_at = case when v_live and (v_starts, v_ends, btrim(p_location)) is distinct from (e.starts_at, e.ends_at, e.location)
        then now() else e.rescheduled_at end
    where id = e.id;
  end if;

  if p_publish and not v_live then
    -- Quem cria um encontro entre colegas já conta como presença, e pode mudar a resposta. No oficial, não.
    if not v_official then
      insert into public.event_participants (org_id, event_id, user_id, status) values (e.org_id, e.id, e.organizer_id, 'going')
      on conflict do nothing;
    else
      perform private.audit(e.org_id, 'event.published', 'event', e.id, btrim(p_title), e.company_id);
    end if;
  elsif v_live then
    perform private.settle_event(e.id);
    if v_official then perform private.audit(e.org_id, 'event.updated', 'event', e.id, btrim(p_title), e.company_id); end if;
  end if;
  return jsonb_build_object('id', e.id, 'unused', case when p_id is not null and e.cover_path is distinct from v_cover then e.cover_path end);
end $$;

-- O evento cancelado continua visível, com o motivo, para quem contava com ele.
create function public.cancel_event(p_event uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); e public.events := private.lock_event(m, p_event, true);
begin
  if e.status <> 'scheduled' or e.ends_at <= now() then perform private.fail('EVENT_CLOSED'); end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then perform private.fail('REASON_REQUIRED'); end if;
  update public.events set status = 'cancelled', cancel_reason = btrim(p_reason) where id = e.id;
  if e.official or e.organizer_id <> m.user_id then
    perform private.audit(e.org_id, 'event.cancelled', 'event', e.id, e.title, e.company_id, jsonb_build_object('reason', btrim(p_reason)));
  end if;
end $$;

-- Só rascunho é apagado de verdade: ninguém além de quem criou chegou a ver. Devolve a capa, para apagar o arquivo.
create function public.delete_event_draft(p_event uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_cover text;
begin
  delete from public.events where id = p_event and organizer_id = m.user_id and status = 'draft' returning cover_path into v_cover;
  if not found then perform private.fail('NOT_FOUND'); end if;
  return v_cover;
end $$;

-- Leitura --------------------------------------------------------------------

-- Recusas não são mostradas a ninguém, nem em número: participar é voluntário.
create function private.event_json(m private.member, e public.events) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'title', e.title, 'category', e.category, 'official', e.official,
    'starts_at', e.starts_at, 'ends_at', e.ends_at, 'timezone', e.timezone, 'location', e.location, 'cover', e.cover_path,
    'status', case when e.status = 'scheduled' and e.ends_at <= now() then 'done' else e.status::text end,
    'started', e.starts_at <= now(), 'capacity', e.capacity, 'audience', e.audience,
    'company', (select c.name from public.companies c where c.id = e.company_id),
    'community', (select jsonb_build_object('id', c.id, 'name', c.name, 'members_only', c.members_only) from public.communities c where c.id = e.community_id),
    'going', n.going, 'maybe', n.maybe, 'waitlist', n.waitlist,
    'mine', p.status, 'promoted', p.promoted_at is not null,
    'changed', coalesce(p.status <> 'declined' and p.responded_at < e.rescheduled_at, false),
    'faces', (select coalesce(jsonb_agg(f.j), '[]') from (
      select jsonb_build_object('id', x.id, 'name', x.display_name, 'avatar', x.avatar_path) as j
      from public.event_participants g join private.people x on x.id = g.user_id
      where g.event_id = e.id and g.status = 'going' and not private.is_blocked(m.user_id, x.id)
      order by g.queued_at limit 4) f))
  from (select count(*) filter (where status = 'going') as going, count(*) filter (where status = 'maybe') as maybe,
          count(*) filter (where status = 'waitlist') as waitlist from public.event_participants where event_id = e.id) n
  left join public.event_participants p on p.event_id = e.id and p.user_id = m.user_id
$$;

create function public.get_event(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.event_json(x.m, e) || jsonb_build_object('description', e.description, 'rules', e.rules, 'cancel_reason', e.cancel_reason,
    'organizer', case when not private.is_blocked((x.m).user_id, e.organizer_id) then private.person_json(e.organizer_id) end,
    'organizing', e.organizer_id = (x.m).user_id,
    'can_edit', private.can_edit_event(x.m, e) and e.status <> 'cancelled' and (e.status = 'draft' or e.ends_at > now()),
    'can_cancel', private.can_cancel_event(x.m, e) and e.ends_at > now(),
    'can_answer', private.can_view_event(x.m, e) and e.status = 'scheduled' and e.starts_at > now(),
    'position', (select count(*) from public.event_participants w join public.event_participants p on p.event_id = w.event_id
      and p.user_id = (x.m).user_id and p.status = 'waitlist'
      where w.event_id = e.id and w.status = 'waitlist' and (w.queued_at, w.user_id) <= (p.queued_at, p.user_id)),
    'people', (select coalesce(jsonb_agg(private.person_json(g.user_id) || jsonb_build_object('status', g.status) order by g.status, g.queued_at), '[]') from (
      -- Talvez e fila só interessam a quem organiza.
      select p.user_id, p.status, p.queued_at from public.event_participants p join private.people w on w.id = p.user_id
      where p.event_id = e.id and (p.status = 'going' or (p.status in ('maybe', 'waitlist') and private.can_edit_event(x.m, e)))
        and not private.is_blocked((x.m).user_id, p.user_id)
      order by p.status, p.queued_at limit 300) g))
  from (select private.current_member() as m) x join public.events e on e.id = p_id and private.can_open_event(x.m, e)
$$;

-- Uma consulta para a agenda inteira. 'upcoming': o que vem. 'mine': onde a pessoa está ou o que organiza, com rascunhos.
-- 'past': histórico. 'range': calendário, entre duas datas no relógio de cada evento.
-- Cancelado só aparece para quem organizou ou contava com ele.
create function public.list_events(
  p_scope text default 'upcoming', p_category public.community_category default null, p_community uuid default null,
  p_from date default null, p_to date default null, p_after timestamptz default null, p_after_id uuid default null, p_limit int default 12
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m private.member := private.require_member();
  v_limit int := least(greatest(coalesce(p_limit, 12), 1), 200);
  v_past boolean := p_scope = 'past';
  v_rows jsonb;
begin
  if p_scope is null or p_scope not in ('upcoming', 'mine', 'past', 'range')
     or (p_scope = 'range' and (p_from is null or p_to is null or p_to - p_from not between 0 and 62)) then
    perform private.fail('INVALID_INPUT');
  end if;
  select coalesce(jsonb_agg(private.event_json(m, x.e) order by
      case when v_past then (x.e).starts_at end desc, case when v_past then (x.e).id end desc, (x.e).starts_at, (x.e).id), '[]') into v_rows
  from (
    select e from public.events e left join public.event_participants p on p.event_id = e.id and p.user_id = m.user_id
    where e.org_id = m.org_id and e.status <> 'removed'
      and (p_category is null or e.category = p_category)
      and (p_community is null or e.community_id = p_community)
      and case p_scope
        when 'past' then e.ends_at <= now() and e.status = 'scheduled'
        when 'range' then e.starts_at >= p_from - interval '2 days' and e.starts_at < p_to + interval '3 days'
          and (e.starts_at at time zone e.timezone)::date between p_from and p_to
        else e.ends_at > now() end
      and (e.status = 'scheduled' or e.organizer_id = m.user_id or (e.status = 'cancelled' and p.status in ('going', 'maybe', 'waitlist')))
      and (e.status <> 'draft' or p_scope = 'mine')
      and (p_scope <> 'mine' or e.organizer_id = m.user_id or p.status in ('going', 'maybe', 'waitlist'))
      and (p_after is null or case when v_past then (e.starts_at, e.id) < (p_after, p_after_id) else (e.starts_at, e.id) > (p_after, p_after_id) end)
      and private.can_open_event(m, e)
    order by case when v_past then e.starts_at end desc, case when v_past then e.id end desc, e.starts_at, e.id limit v_limit + 1
  ) x;
  return jsonb_build_object(
    'events', case when jsonb_array_length(v_rows) > v_limit then v_rows - v_limit else v_rows end,
    'next', case when jsonb_array_length(v_rows) > v_limit
      then jsonb_build_object('at', v_rows -> (v_limit - 1) -> 'starts_at', 'id', v_rows -> (v_limit - 1) -> 'id') end);
end $$;

-- Comentários ----------------------------------------------------------------

create function private.can_open_comment_target(m private.member, c public.comments) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when c.event_id is not null
    then exists (select 1 from public.events e where e.id = c.event_id and private.can_open_event(m, e))
    else exists (select 1 from public.posts p where p.id = c.post_id and private.can_view_post(m, p)) end
$$;

create or replace function private.can_view_comment_id(p_comment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.comments c
    left join public.comments r on r.id = c.parent_id
    where c.id = p_comment and private.can_view_comment(private.current_member(), c)
      and (r.id is null or private.can_view_comment(private.current_member(), r))
      and private.can_open_comment_target(private.current_member(), c))
$$;

create function public.event_comments(p_event uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.comment_json(x.m, c) order by c.created_at, c.id), '[]')
  from (select private.current_member() as m) x
  join public.events e on e.id = p_event and private.can_open_event(x.m, e)
  join public.comments c on c.event_id = e.id and private.can_view_comment(x.m, c)
  where c.parent_id is null or exists (
    select 1 from public.comments r where r.id = c.parent_id and private.can_view_comment(x.m, r))
$$;

create function public.add_event_comment(p_event uuid, p_parent uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_parent public.comments; v public.comments;
begin
  if (private.require_event(m, p_event)).status <> 'scheduled' then perform private.fail('INVALID_STATE'); end if;
  if p_parent is not null then
    select * into v_parent from public.comments where id = p_parent and event_id = p_event;
    if v_parent.id is null or not private.can_view_comment(m, v_parent) then perform private.fail('NOT_FOUND'); end if;
  end if;
  perform private.throttle(m.user_id, 'comment', 60, '10 minutes');
  insert into public.comments (org_id, event_id, author_id, parent_id, body)
  values (m.org_id, p_event, m.user_id, coalesce(v_parent.parent_id, v_parent.id), btrim(p_body)) returning * into v;
  return private.comment_json(m, v);
end $$;

create or replace function public.like_comment(p_id uuid, p_like boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v public.comments;
begin
  if not p_like then
    delete from public.comment_reactions where comment_id = p_id and user_id = m.user_id;
    return;
  end if;
  select * into v from public.comments where id = p_id;
  if v.id is null or not private.can_view_comment(m, v) or not private.can_open_comment_target(m, v) then
    perform private.fail('NOT_FOUND');
  end if;
  perform private.throttle(m.user_id, 'react', 120, '10 minutes');
  insert into public.comment_reactions (org_id, comment_id, user_id) values (m.org_id, p_id, m.user_id) on conflict do nothing;
end $$;

-- Denúncias ------------------------------------------------------------------

create or replace function public.report_content(
  p_type public.report_target, p_id uuid, p_reason public.report_reason, p_details text
) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_owner uuid; v_text text; v_comment public.comments; v_event public.events;
begin
  case p_type
    when 'post' then
      v_owner := (private.require_post(m, p_id)).author_id;
      select body || coalesce((select E'\n[' || count(*) || ' foto(s)]' from public.post_media where post_id = p_id having count(*) > 0), '')
        into v_text from public.posts where id = p_id;
    when 'comment' then
      select * into v_comment from public.comments where id = p_id;
      if v_comment.id is null or not private.can_view_comment(m, v_comment) or not private.can_open_comment_target(m, v_comment) then
        perform private.fail('NOT_FOUND');
      end if;
      v_owner := v_comment.author_id; v_text := v_comment.body;
    when 'community' then
      select created_by, concat_ws(E'\n', name, description, rules) into v_owner, v_text
      from public.communities where id = p_id and org_id = m.org_id and status = 'active';
    when 'event' then
      v_event := private.require_event(m, p_id);
      v_owner := v_event.organizer_id;
      v_text := concat_ws(E'\n', v_event.title, v_event.description, v_event.location, v_event.rules);
    when 'profile' then
      select id, concat_ws(E'\n', display_name, nickname, bio) into v_owner, v_text from private.people
      where id = p_id and org_id = m.org_id and not private.is_blocked(m.user_id, id);
  end case;
  if v_owner is null then perform private.fail('NOT_FOUND'); end if;
  if v_owner = m.user_id then perform private.fail('INVALID_INPUT'); end if;
  perform private.throttle(m.user_id, 'report', 20, '1 day');
  insert into public.reports (org_id, company_id, reporter_id, target_type, target_id, target_owner_id, reason, details, evidence)
  select m.org_id, r.company_id, m.user_id, p_type, p_id, v_owner, p_reason, nullif(btrim(p_details), ''), v_text
  from public.users u join public.employee_roster r on r.id = u.roster_id where u.id = v_owner
  on conflict do nothing;
end $$;

create or replace function public.moderation_queue(p_open boolean default true) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_companies uuid[] := private.permitted_companies('content.moderate');
begin
  if cardinality(v_companies) = 0 then perform private.fail('FORBIDDEN'); end if;
  return (select coalesce(jsonb_agg(x.j), '[]') from (
    select jsonb_build_object('id', r.id, 'target_type', r.target_type, 'target_id', r.target_id, 'reason', r.reason,
      'details', r.details, 'evidence', r.evidence, 'status', r.status, 'created_at', r.created_at, 'decided_at', r.decided_at,
      'justification', r.justification, 'owner', o.full_name, 'reporter', w.full_name,
      'media', case r.target_type
        when 'post' then (select coalesce(jsonb_agg(pm.path order by pm.position), '[]') from public.post_media pm where pm.post_id = r.target_id)
        when 'event' then (select coalesce(jsonb_agg(e.cover_path), '[]') from public.events e where e.id = r.target_id and e.cover_path is not null)
        else '[]' end) as j
    from public.reports r
    join public.users ou on ou.id = r.target_owner_id join public.employee_roster o on o.id = ou.roster_id
    join public.users wu on wu.id = r.reporter_id join public.employee_roster w on w.id = wu.roster_id
    where r.org_id = m.org_id and r.company_id = any (v_companies) and m.user_id not in (r.target_owner_id, r.reporter_id)
      and (r.status in ('open', 'in_review')) = p_open
    order by case when p_open then r.created_at end, r.decided_at desc limit 100) x);
end $$;

create or replace function public.decide_report(p_id uuid, p_remove boolean, p_justification text) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member; v public.reports;
begin
  select * into v from public.reports where id = p_id and org_id = (private.current_member()).org_id for update;
  m := private.require_admin('content.moderate', v.company_id);
  if v.id is null then perform private.fail('NOT_FOUND'); end if;
  if m.user_id in (v.target_owner_id, v.reporter_id) then perform private.fail('FORBIDDEN'); end if;
  if v.status not in ('open', 'in_review') then perform private.fail('INVALID_STATE'); end if;
  if char_length(btrim(coalesce(p_justification, ''))) < 5 then perform private.fail('REASON_REQUIRED'); end if;
  if p_remove then
    case v.target_type
      when 'post' then update public.posts set status = 'removed' where id = v.target_id;
      when 'comment' then update public.comments set status = 'removed' where id = v.target_id;
      when 'community' then update public.communities set status = 'inactive' where id = v.target_id;
      when 'event' then update public.events set status = 'removed' where id = v.target_id;
      -- O nome é dado oficial. Saem do perfil só os textos livres e a foto.
      when 'profile' then update public.profiles set bio = null, nickname = null, help_topics = null, avatar_path = null where user_id = v.target_id;
    end case;
  end if;
  update public.reports set status = case when p_remove then 'resolved'::public.report_status else 'dismissed' end,
    moderator_id = m.user_id, justification = btrim(p_justification), decided_at = now()
  where org_id = v.org_id and target_type = v.target_type and target_id = v.target_id and status in ('open', 'in_review');
  perform private.audit(v.org_id, case when p_remove then 'content.removed' else 'report.dismissed' end,
    v.target_type::text, v.target_id, null, v.company_id,
    jsonb_build_object('reason', v.reason, 'justification', btrim(p_justification)));
end $$;

-- Arquivos -------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('events', 'events', false, 5242880, array['image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.can_read_file(p_bucket text, p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.current_member() m where m.user_id is not null and p_name like m.org_id || '/%' and (
      p_name like m.org_id || '/' || m.user_id || '/%'
      or case p_bucket
        when 'avatars' then exists (select 1 from private.people p
          where p.avatar_path = p_name and p.org_id = m.org_id and not private.is_blocked(m.user_id, p.id))
        when 'communities' then exists (select 1 from public.communities c
          where c.cover_path = p_name and c.org_id = m.org_id and c.status = 'active')
        when 'posts' then exists (select 1 from public.post_media pm join public.posts p on p.id = pm.post_id
          where pm.path = p_name and (private.can_view_post(row(m.*)::private.member, p) or exists (
            select 1 from public.reports r where r.target_type = 'post' and r.target_id = p.id
              and r.company_id = any (private.permitted_companies('content.moderate')))))
        when 'events' then exists (select 1 from public.events e
          where e.cover_path = p_name and (private.can_open_event(row(m.*)::private.member, e) or exists (
            select 1 from public.reports r where r.target_type = 'event' and r.target_id = e.id
              and r.company_id = any (private.permitted_companies('content.moderate')))))
        else false end))
$$;
create or replace function private.can_delete_file(p_bucket text, p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_write_file(p_name)
    and not (p_bucket = 'posts' and exists (select 1 from public.post_media where path = p_name))
    and not (p_bucket = 'events' and exists (select 1 from public.events where cover_path = p_name))
$$;
alter policy flow_files_read on storage.objects
  using (bucket_id in ('avatars', 'posts', 'communities', 'events') and private.can_read_file(bucket_id, name));
alter policy flow_files_insert on storage.objects
  with check (bucket_id in ('avatars', 'posts', 'communities', 'events') and private.can_write_file(name));
alter policy flow_files_delete on storage.objects
  using (bucket_id in ('avatars', 'posts', 'communities', 'events') and private.can_delete_file(bucket_id, name));

-- RLS ------------------------------------------------------------------------

alter table public.events enable row level security;
alter table public.event_participants enable row level security;
revoke all on public.events, public.event_participants from anon, authenticated;
grant select on public.events, public.event_participants to authenticated;
create policy events_read on public.events for select to authenticated
  using (org_id = (select private.current_org()) and private.can_open_event_id(id));
-- A lista de presença chega por public.get_event, que aplica bloqueio e esconde recusas.
create policy event_participants_own on public.event_participants for select to authenticated
  using (org_id = (select private.current_org()) and user_id = (select auth.uid()));

revoke execute on all functions in schema private from public, anon;
revoke execute on all functions in schema public from public, anon;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
grant execute on function private.can_open_event_id(uuid) to authenticated;
grant execute on function
  public.rsvp_event(uuid, public.attendance),
  public.save_event(uuid, uuid, text, text, public.community_category, date, time, time, text, text, int, text, public.audience, uuid, boolean, text, boolean),
  public.cancel_event(uuid, text), public.delete_event_draft(uuid), public.get_event(uuid),
  public.list_events(text, public.community_category, uuid, date, date, timestamptz, uuid, int),
  public.event_comments(uuid), public.add_event_comment(uuid, uuid, text)
to authenticated;
