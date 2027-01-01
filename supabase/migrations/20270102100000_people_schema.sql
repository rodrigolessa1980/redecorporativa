-- FLOW Connect · Fase 2 · Pessoas: perfil, habilidades, afinidades, privacidade, conexões e bloqueios.
-- As tabelas abaixo só mostram a cada pessoa o que é dela. Ver dados de um colega só é possível
-- pelas funções de leitura, que aplicam audiência, bloqueio e vínculo ativo no mesmo lugar.

create extension if not exists unaccent with schema extensions;

create type public.audience as enum (
  'only_me', 'connections', 'department', 'branch', 'company', 'community', 'organization'
);
create type public.interest_kind as enum ('hobby', 'sport', 'game', 'music', 'travel', 'other');
create type public.profile_item_kind as enum ('education', 'course', 'certification', 'experience', 'project');

-- Texto sem acento e em minúsculas, para busca e para não duplicar "Logística" e "logistica".
create function private.norm(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, ''))), '\s+', ' ', 'g'))
$$;

alter table public.profiles
  add column avatar_path text,
  add column can_help boolean not null default false,
  add column help_topics text check (char_length(help_topics) <= 280);
create unique index profiles_avatar_key on public.profiles (avatar_path) where avatar_path is not null;

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  slug text not null,
  created_at timestamptz not null default now(),
  unique (org_id, id),
  unique (org_id, slug)
);
create table public.user_skills (
  org_id uuid not null,
  user_id uuid not null,
  skill_id uuid not null,
  primary key (user_id, skill_id),
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade,
  foreign key (org_id, skill_id) references public.skills (org_id, id) on delete cascade
);
create index user_skills_skill_idx on public.user_skills (skill_id);

create table public.interests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  kind public.interest_kind not null,
  name text not null check (char_length(name) between 2 and 40),
  slug text not null,
  created_at timestamptz not null default now(),
  unique (org_id, id),
  unique (org_id, kind, slug)
);
create table public.user_interests (
  org_id uuid not null,
  user_id uuid not null,
  interest_id uuid not null,
  primary key (user_id, interest_id),
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade,
  foreign key (org_id, interest_id) references public.interests (org_id, id) on delete cascade
);
create index user_interests_interest_idx on public.user_interests (interest_id);

create table public.profile_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  user_id uuid not null,
  kind public.profile_item_kind not null,
  title text not null check (char_length(title) between 2 and 120),
  place text check (char_length(place) <= 120),
  year integer check (year between 1950 and 2100),
  created_at timestamptz not null default now(),
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);
create index profile_items_user_idx on public.profile_items (user_id, kind, year desc);

-- Sem linha, valem os padrões abaixo, aplicados em private.people.
create table public.privacy_settings (
  user_id uuid primary key,
  org_id uuid not null,
  professional public.audience not null default 'organization' check (professional <> 'community'),
  personal public.audience not null default 'organization' check (personal <> 'community'),
  show_email boolean not null default false,
  updated_at timestamptz not null default now(),
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);

create table public.follows (
  org_id uuid not null,
  follower_id uuid not null,
  followed_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id),
  foreign key (org_id, follower_id) references public.users (org_id, id) on delete cascade,
  foreign key (org_id, followed_id) references public.users (org_id, id) on delete cascade
);
create index follows_followed_idx on public.follows (followed_id);

create table public.blocks (
  org_id uuid not null,
  blocker_id uuid not null,
  blocked_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id),
  foreign key (org_id, blocker_id) references public.users (org_id, id) on delete cascade,
  foreign key (org_id, blocked_id) references public.users (org_id, id) on delete cascade
);
create index blocks_blocked_idx on public.blocks (blocked_id);

-- Autorização ----------------------------------------------------------------

create function private.is_blocked(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
                 where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a))
$$;

-- Conexão é quando as duas pessoas seguem uma à outra: uma só não se dá acesso ao conteúdo da outra.
create function private.is_connected(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.follows where follower_id = p_a and followed_id = p_b)
     and exists (select 1 from public.follows where follower_id = p_b and followed_id = p_a)
$$;

-- Pessoas com vínculo ativo e perfil concluído. Quem foi suspenso ou desligado some daqui na hora.
create view private.people as
select u.id, u.org_id, u.email, p.display_name, p.nickname, p.bio, p.avatar_path, p.can_help, p.help_topics,
  r.company_id, r.branch_id, r.department_id, r.job_title, r.hired_on,
  c.name as company, b.name as branch, b.city, b.state, d.name as department,
  coalesce(s.professional, 'organization') as professional,
  coalesce(s.personal, 'organization') as personal,
  coalesce(s.show_email, false) as show_email
from public.users u
join public.profiles p on p.user_id = u.id and p.completed_at is not null
join public.employee_roster r on r.id = u.roster_id and r.status = 'active'
join public.companies c on c.id = r.company_id and c.status = 'active'
left join public.branches b on b.id = r.branch_id
left join public.departments d on d.id = r.department_id
left join public.privacy_settings s on s.user_id = u.id
where u.status = 'active';

-- Regra única de audiência. Recebe onde o dono do conteúdo estava e decide se quem olha alcança.
-- 'community' é resolvida por private.can_view_post, nunca aqui.
create function private.in_audience(
  m private.member, p_owner uuid, p_audience public.audience, p_company uuid, p_branch uuid, p_department uuid
) returns boolean
language sql stable security definer set search_path = '' as $$
  select m.user_id is not null and (m.user_id = p_owner or coalesce(case p_audience
    when 'organization' then true
    when 'company' then m.company_id = p_company
    when 'branch' then m.branch_id = p_branch
    when 'department' then m.department_id = p_department
    when 'connections' then private.is_connected(m.user_id, p_owner)
    else false end, false))
$$;

create function private.person_json(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', display_name, 'avatar', avatar_path, 'company', company,
                            'department', department, 'job_title', job_title)
  from private.people where id = p_user
$$;

-- Limite por pessoa, contado no próprio histórico. Protege contra automação e cliques repetidos.
create table private.action_log (
  user_id uuid not null references public.users (id) on delete cascade,
  action text not null,
  created_at timestamptz not null default now()
);
create index action_log_idx on private.action_log (user_id, action, created_at);
alter table private.action_log enable row level security;
revoke all on private.action_log from public, anon, authenticated;

create function private.throttle(p_user uuid, p_action text, p_max int, p_window interval) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || p_action, 0));
  delete from private.action_log where user_id = p_user and action = p_action and created_at < now() - p_window;
  if (select count(*) from private.action_log where user_id = p_user and action = p_action) >= p_max then
    perform private.fail('TOO_MANY');
  end if;
  insert into private.action_log (user_id, action) values (p_user, p_action);
end $$;

create function private.require_member() returns private.member
language plpgsql stable security definer set search_path = '' as $$
declare m private.member := private.current_member();
begin
  if m.user_id is null then perform private.fail('FORBIDDEN'); end if;
  return m;
end $$;

-- Escrita --------------------------------------------------------------------

-- Substitui a lista inteira. Nomes iguais, com ou sem acento, reaproveitam o registro da organização.
create function private.set_skills(m private.member, p_names text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(cardinality(p_names), 0) > 30 then perform private.fail('INVALID_INPUT'); end if;
  insert into public.skills (org_id, name, slug)
  select distinct on (private.norm(n)) m.org_id, btrim(n), private.norm(n)
  from unnest(p_names) with ordinality as x(n, pos) order by private.norm(n), pos
  on conflict do nothing;
  delete from public.user_skills where user_id = m.user_id;
  insert into public.user_skills (org_id, user_id, skill_id)
  select distinct m.org_id, m.user_id, s.id from unnest(p_names) n
  join public.skills s on s.org_id = m.org_id and s.slug = private.norm(n);
end $$;

create function public.save_my_professional(
  p_skills text[], p_items jsonb, p_can_help boolean, p_help_topics text, p_visibility public.audience
) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 40 then
    perform private.fail('INVALID_INPUT');
  end if;
  perform private.set_skills(m, p_skills);
  delete from public.profile_items where user_id = m.user_id;
  insert into public.profile_items (org_id, user_id, kind, title, place, year)
  select m.org_id, m.user_id, x.kind, btrim(x.title), nullif(btrim(x.place), ''), x.year
  from jsonb_to_recordset(p_items) as x(kind public.profile_item_kind, title text, place text, year int);
  update public.profiles set can_help = coalesce(p_can_help, false), help_topics = nullif(btrim(p_help_topics), '')
  where user_id = m.user_id;
  insert into public.privacy_settings (user_id, org_id, professional) values (m.user_id, m.org_id, p_visibility)
  on conflict (user_id) do update set professional = excluded.professional, updated_at = now();
end $$;

create function private.parse_interests(p jsonb) returns table (kind public.interest_kind, name text, slug text)
language sql stable set search_path = '' as $$
  select distinct on (k, private.norm(n)) k::public.interest_kind, btrim(n), private.norm(n)
  from jsonb_each(p) as e(k, v) cross join jsonb_array_elements_text(v) n
$$;

-- p_interests: {"sport": ["Corrida"], "hobby": ["Fotografia"]}
create function public.save_my_personal(p_interests jsonb, p_visibility public.audience) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  if jsonb_typeof(p_interests) is distinct from 'object'
     or (select count(*) from private.parse_interests(p_interests)) > 60 then
    perform private.fail('INVALID_INPUT');
  end if;
  insert into public.interests (org_id, kind, name, slug)
  select m.org_id, w.kind, w.name, w.slug from private.parse_interests(p_interests) w on conflict do nothing;
  delete from public.user_interests where user_id = m.user_id;
  insert into public.user_interests (org_id, user_id, interest_id)
  select m.org_id, m.user_id, i.id from private.parse_interests(p_interests) w
  join public.interests i on i.org_id = m.org_id and i.kind = w.kind and i.slug = w.slug;
  insert into public.privacy_settings (user_id, org_id, personal) values (m.user_id, m.org_id, p_visibility)
  on conflict (user_id) do update set personal = excluded.personal, updated_at = now();
end $$;

create function public.save_my_privacy(
  p_professional public.audience, p_personal public.audience, p_show_email boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  insert into public.privacy_settings (user_id, org_id, professional, personal, show_email)
  values (m.user_id, m.org_id, p_professional, p_personal, coalesce(p_show_email, false))
  on conflict (user_id) do update set professional = excluded.professional, personal = excluded.personal,
    show_email = excluded.show_email, updated_at = now();
end $$;

-- Devolve o caminho anterior para a aplicação apagar o arquivo que ficou sem uso.
create function public.set_my_avatar(p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_old text;
begin
  if p_path is not null and not exists (
    select 1 from storage.objects where bucket_id = 'avatars' and name = p_path
      and name like m.org_id || '/' || m.user_id || '/%') then
    perform private.fail('INVALID_INPUT');
  end if;
  select avatar_path into v_old from public.profiles where user_id = m.user_id for update;
  update public.profiles set avatar_path = p_path where user_id = m.user_id;
  return v_old;
end $$;

create function public.follow_user(p_user uuid, p_follow boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  if not p_follow then
    delete from public.follows where follower_id = m.user_id and followed_id = p_user;
    return;
  end if;
  if p_user = m.user_id or private.is_blocked(m.user_id, p_user)
     or not exists (select 1 from private.people where id = p_user and org_id = m.org_id) then
    perform private.fail('NOT_FOUND');
  end if;
  insert into public.follows (org_id, follower_id, followed_id) values (m.org_id, m.user_id, p_user)
  on conflict do nothing;
end $$;

create function public.block_user(p_user uuid, p_block boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  if not p_block then
    delete from public.blocks where blocker_id = m.user_id and blocked_id = p_user;
    return;
  end if;
  if p_user = m.user_id or not exists (select 1 from public.users where id = p_user and org_id = m.org_id) then
    perform private.fail('NOT_FOUND');
  end if;
  insert into public.blocks (org_id, blocker_id, blocked_id) values (m.org_id, m.user_id, p_user)
  on conflict do nothing;
  delete from public.follows where (follower_id = m.user_id and followed_id = p_user)
    or (follower_id = p_user and followed_id = m.user_id);
end $$;

-- Leitura --------------------------------------------------------------------

create function public.my_blocks() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.blocked_id, 'name', p.display_name) order by p.display_name), '[]')
  from private.current_member() m
  join public.blocks b on b.blocker_id = m.user_id
  join public.profiles p on p.user_id = b.blocked_id
$$;

create function private.skills_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(s.name order by s.name), '[]')
  from public.user_skills us join public.skills s on s.id = us.skill_id where us.user_id = p_user
$$;
create function private.interests_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', i.kind, 'name', i.name) order by i.kind, i.name), '[]')
  from public.user_interests ui join public.interests i on i.id = ui.interest_id where ui.user_id = p_user
$$;

-- Perfil de um colega. Seções fora da audiência voltam nulas, e a tela diz que são reservadas sem dizer o que há nelas.
create function public.get_profile(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m private.member := private.require_member();
  p private.people;
  v_prof boolean; v_pers boolean;
begin
  select * into p from private.people where id = p_user and org_id = m.org_id;
  if p.id is null or private.is_blocked(m.user_id, p_user) then return null; end if;
  v_prof := private.in_audience(m, p.id, p.professional, p.company_id, p.branch_id, p.department_id);
  v_pers := private.in_audience(m, p.id, p.personal, p.company_id, p.branch_id, p.department_id);
  return private.person_json(p.id) || jsonb_build_object(
    'nickname', p.nickname, 'bio', p.bio, 'branch', p.branch, 'city', p.city, 'state', p.state,
    'mine', p.id = m.user_id,
    'email', case when p.show_email or p.id = m.user_id then p.email end,
    'following', exists (select 1 from public.follows where follower_id = m.user_id and followed_id = p.id),
    'follows_me', exists (select 1 from public.follows where follower_id = p.id and followed_id = m.user_id),
    'professional', case when v_prof then jsonb_build_object(
      'hired_on', p.hired_on, 'can_help', p.can_help, 'help_topics', p.help_topics, 'skills', private.skills_of(p.id),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', i.kind, 'title', i.title, 'place', i.place, 'year', i.year)
                 order by i.year desc nulls last, i.title), '[]') from public.profile_items i where i.user_id = p.id)) end,
    'personal', case when v_pers then jsonb_build_object('interests', private.interests_of(p.id)) end
  );
end $$;

-- Meus próprios dados, para as telas de edição.
create function public.my_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.get_profile(m.user_id) || jsonb_build_object('privacy', jsonb_build_object(
    'professional', p.professional, 'personal', p.personal, 'show_email', p.show_email))
  from private.current_member() m join private.people p on p.id = m.user_id
$$;

-- Aceita perguntas como "Quem sabe Power BI?": tira as palavras de ligação e exige todas as outras.
create function private.search_terms(p_query text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(t), '{}') from (
    select t from regexp_split_to_table(private.norm(left(p_query, 120)), '[^a-z0-9+#.]+') t
    where t <> '' and t <> all (array['quem','sabe','sabem','possui','possuem','tem','conhece','conhecem','conhecimento',
      'conhecimentos','experiencia','experiencias','trabalha','trabalham','pratica','praticam','joga','jogam','gosta',
      'gostam','entende','entendem','pode','ajudar','com','em','de','da','do','das','dos','no','na','e','o','a','os','as',
      'um','uma','que','para','sobre'])
    limit 8
  ) x
$$;

-- Diretório. Só procura no que quem busca tem permissão de ver, para a busca não revelar dado reservado.
create function public.search_people(
  p_query text default null, p_company uuid default null, p_can_help boolean default false,
  p_after text default null, p_after_id uuid default null, p_limit int default 24
) returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as materialized (select * from private.current_member() x where x.user_id is not null),
  terms as materialized (select private.search_terms(p_query) as t),
  seen as (
    select p.*, private.norm(p.display_name) as sort_name,
      private.in_audience(row(m.*)::private.member, p.id, p.professional, p.company_id, p.branch_id, p.department_id) as prof,
      private.in_audience(row(m.*)::private.member, p.id, p.personal, p.company_id, p.branch_id, p.department_id) as pers
    from m join private.people p on p.org_id = m.org_id
    where (p_company is null or p.company_id = p_company)
      and not exists (select 1 from public.blocks b where (b.blocker_id = m.user_id and b.blocked_id = p.id)
                                                      or (b.blocker_id = p.id and b.blocked_id = m.user_id))
  ),
  found as (
    select s.* from seen s cross join terms
    where (not coalesce(p_can_help, false) or (s.prof and s.can_help))
      and (p_after is null or (s.sort_name, s.id) > (p_after, p_after_id))
      and (cardinality(terms.t) = 0 or (
        select bool_and(position(t in doc.d) > 0) from unnest(terms.t) t cross join lateral (
          select private.norm(concat_ws(' ', s.display_name, s.nickname, s.job_title, s.company, s.branch, s.city, s.department,
            case when s.prof then concat_ws(' ', s.help_topics,
              (select string_agg(k.name, ' ') from public.user_skills us join public.skills k on k.id = us.skill_id where us.user_id = s.id),
              (select string_agg(concat_ws(' ', i.title, i.place), ' ') from public.profile_items i where i.user_id = s.id)) end,
            case when s.pers then
              (select string_agg(i.name, ' ') from public.user_interests ui join public.interests i on i.id = ui.interest_id where ui.user_id = s.id) end
          )) as d offset 0) doc))
    order by s.sort_name, s.id limit least(greatest(p_limit, 1), 50) + 1
  ),
  page as (select * from found order by sort_name, id limit least(greatest(p_limit, 1), 50))
  select jsonb_build_object(
    'people', coalesce((select jsonb_agg(private.person_json(f.id) || jsonb_build_object(
        'nickname', f.nickname, 'branch', f.branch, 'can_help', f.prof and f.can_help,
        'following', exists (select 1 from public.follows w, m where w.follower_id = m.user_id and w.followed_id = f.id),
        'mine', f.id = (select user_id from m),
        'skills', case when f.prof then private.skills_of(f.id) else '[]' end,
        'interests', case when f.pers then private.interests_of(f.id) else '[]' end)
      order by f.sort_name, f.id) from page f), '[]'),
    'next', case when (select count(*) from found) > (select count(*) from page)
      then (select jsonb_build_object('name', sort_name, 'id', id) from page order by sort_name desc, id desc limit 1) end)
$$;

-- Nomes já usados, para completar enquanto a pessoa digita. Só os que alguém deixou visíveis para toda a organização.
create function public.tag_suggestions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'skills', (select coalesce(jsonb_agg(name order by name), '[]') from (
      select distinct s.name from public.skills s join public.user_skills u on u.skill_id = s.id
      join private.people p on p.id = u.user_id and p.professional = 'organization'
      where s.org_id = m.org_id order by s.name limit 300) x),
    'interests', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'name', name) order by name), '[]') from (
      select distinct i.kind, i.name from public.interests i join public.user_interests u on u.interest_id = i.id
      join private.people p on p.id = u.user_id and p.personal = 'organization'
      where i.org_id = m.org_id order by i.name limit 300) x))
  from private.current_member() m where m.user_id is not null
$$;

-- RLS: cada pessoa lê só as próprias linhas.
do $$
declare t text;
begin
  foreach t in array array['skills','interests','user_skills','user_interests','profile_items','privacy_settings','follows','blocks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
  foreach t in array array['user_skills','user_interests','profile_items','privacy_settings'] loop
    execute format('create policy %I on public.%I for select to authenticated
      using (org_id = (select private.current_org()) and user_id = (select auth.uid()))', t || '_own', t);
  end loop;
end $$;
-- Um nome raro de habilidade ou interesse pode identificar alguém que o reservou: só aparece quem também o usa.
create policy skills_own on public.skills for select to authenticated using (
  org_id = (select private.current_org()) and exists (
    select 1 from public.user_skills u where u.skill_id = id and u.user_id = (select auth.uid())));
create policy interests_own on public.interests for select to authenticated using (
  org_id = (select private.current_org()) and exists (
    select 1 from public.user_interests u where u.interest_id = id and u.user_id = (select auth.uid())));
create policy follows_own on public.follows for select to authenticated using (
  org_id = (select private.current_org()) and (select auth.uid()) in (follower_id, followed_id));
create policy blocks_own on public.blocks for select to authenticated using (
  org_id = (select private.current_org()) and blocker_id = (select auth.uid()));
