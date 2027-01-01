-- FLOW Connect · Fase 2 · Comunidades, publicações, comentários, reações e denúncias.

create type public.community_category as enum (
  'sport', 'games', 'food', 'travel', 'outdoors', 'pets', 'arts', 'reading', 'technology', 'career', 'volunteering', 'other'
);
create type public.community_role as enum ('admin', 'member');
create type public.post_space as enum ('personal', 'professional');
create type public.post_kind as enum ('post', 'achievement', 'recommendation');
-- hidden: guardada pelo autor, só ele vê. removed: retirada pela moderação.
create type public.content_status as enum ('published', 'hidden', 'removed', 'deleted');
create type public.reaction_kind as enum ('like', 'love', 'celebrate', 'support', 'learned');
create type public.report_target as enum ('post', 'comment', 'community', 'profile');
create type public.report_reason as enum (
  'harassment', 'disrespect', 'discrimination', 'inappropriate', 'exposure', 'confidential', 'spam', 'rules'
);
create type public.report_status as enum ('open', 'in_review', 'resolved', 'dismissed');

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  name text not null check (char_length(name) between 3 and 60),
  description text not null check (char_length(description) between 10 and 400),
  rules text check (char_length(rules) <= 2000),
  category public.community_category not null,
  cover_path text,
  -- Entrar é sempre livre. Isto decide se quem ainda não entrou consegue ler.
  members_only boolean not null default false,
  status public.entity_status not null default 'active',
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, created_by) references public.users (org_id, id) on delete restrict
);
create unique index communities_name_key on public.communities (org_id, private.norm(name)) where status = 'active';
create unique index communities_cover_key on public.communities (cover_path) where cover_path is not null;
create trigger touch_updated_at before update on public.communities
  for each row execute function private.touch_updated_at();

create table public.community_members (
  org_id uuid not null,
  community_id uuid not null,
  user_id uuid not null,
  role public.community_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (community_id, user_id),
  foreign key (org_id, community_id) references public.communities (org_id, id) on delete cascade,
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);
create index community_members_user_idx on public.community_members (user_id);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  author_id uuid not null,
  -- Onde o autor estava ao publicar. Mudar de setor depois não abre publicações antigas a outras pessoas.
  company_id uuid not null,
  branch_id uuid,
  department_id uuid,
  community_id uuid,
  shared_post_id uuid,
  space public.post_space not null,
  kind public.post_kind not null default 'post',
  body text not null default '' check (char_length(body) <= 5000),
  audience public.audience not null,
  status public.content_status not null default 'published',
  request_id uuid not null,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, id),
  unique (author_id, request_id),
  check ((audience = 'community') = (community_id is not null)),
  foreign key (org_id, author_id) references public.users (org_id, id) on delete restrict,
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, community_id) references public.communities (org_id, id) on delete restrict,
  foreign key (org_id, shared_post_id) references public.posts (org_id, id) on delete restrict
);
create index posts_feed_idx on public.posts (org_id, created_at desc, id desc) where status = 'published';
create index posts_author_idx on public.posts (author_id, created_at desc);
create index posts_community_idx on public.posts (community_id, created_at desc) where community_id is not null;
create index posts_shared_idx on public.posts (shared_post_id) where shared_post_id is not null;

create table public.post_revisions (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  post_id uuid not null,
  body text not null,
  replaced_at timestamptz not null default now(),
  foreign key (org_id, post_id) references public.posts (org_id, id) on delete cascade
);
create index post_revisions_post_idx on public.post_revisions (post_id);

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  post_id uuid not null,
  position smallint not null check (position between 0 and 3),
  path text not null unique,
  width integer not null check (width between 1 and 10000),
  height integer not null check (height between 1 and 10000),
  alt text check (char_length(alt) <= 200),
  unique (post_id, position),
  foreign key (org_id, post_id) references public.posts (org_id, id) on delete cascade
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  post_id uuid not null,
  author_id uuid not null,
  parent_id uuid,
  body text not null check (char_length(btrim(body)) between 1 and 1500),
  status public.content_status not null default 'published',
  created_at timestamptz not null default now(),
  unique (org_id, id),
  unique (post_id, id),
  foreign key (org_id, post_id) references public.posts (org_id, id) on delete cascade,
  foreign key (org_id, author_id) references public.users (org_id, id) on delete restrict,
  foreign key (post_id, parent_id) references public.comments (post_id, id) on delete cascade
);
create index comments_post_idx on public.comments (post_id, created_at);
create index comments_author_idx on public.comments (author_id);

create table public.reactions (
  org_id uuid not null,
  post_id uuid not null,
  user_id uuid not null,
  kind public.reaction_kind not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id),
  foreign key (org_id, post_id) references public.posts (org_id, id) on delete cascade,
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);
create table public.comment_reactions (
  org_id uuid not null,
  comment_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id),
  foreign key (org_id, comment_id) references public.comments (org_id, id) on delete cascade,
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);
create table public.saved_posts (
  org_id uuid not null,
  user_id uuid not null,
  post_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id),
  foreign key (org_id, post_id) references public.posts (org_id, id) on delete cascade,
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  -- Empresa de quem publicou: define qual moderador alcança a denúncia.
  company_id uuid not null,
  reporter_id uuid not null,
  target_type public.report_target not null,
  target_id uuid not null,
  target_owner_id uuid not null,
  reason public.report_reason not null,
  details text check (char_length(details) <= 500),
  -- Só o texto denunciado no momento da denúncia. Editar ou excluir depois não apaga a evidência.
  evidence text not null,
  status public.report_status not null default 'open',
  moderator_id uuid,
  justification text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, reporter_id) references public.users (org_id, id) on delete restrict,
  foreign key (org_id, target_owner_id) references public.users (org_id, id) on delete restrict
);
create unique index reports_once_idx on public.reports (reporter_id, target_type, target_id) where status in ('open', 'in_review');
create index reports_queue_idx on public.reports (org_id, status, created_at);

insert into public.permissions (key, label, description) values
  ('content.moderate', 'Moderar conteúdo', 'Analisar denúncias e retirar publicações, comentários e comunidades.');
insert into public.role_permissions (role_id, permission_key)
select id, 'content.moderate' from public.roles where org_id is null and key in ('moderador', 'administrador');
update public.roles set description = 'Analisa denúncias e retira conteúdo que fere as regras, dentro do seu escopo.'
where org_id is null and key = 'moderador';

-- Autorização ----------------------------------------------------------------

create function private.is_community_member(p_community uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.community_members where community_id = p_community and user_id = p_user)
$$;

create function private.can_read_community(m private.member, p_community uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.communities c
    where c.id = p_community and c.org_id = m.org_id and c.status = 'active'
      and (not c.members_only or private.is_community_member(c.id, m.user_id)))
$$;

-- Única regra de leitura de publicações. Feed, perfil, comunidade, comentários, reações e arquivos passam por ela.
create function private.can_view_post(m private.member, p public.posts) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    m.user_id is not null and p.org_id = m.org_id
    and case when p.author_id = m.user_id then
      p.status in ('published', 'hidden') and (p.community_id is null or private.can_read_community(m, p.community_id))
    else
      p.status = 'published'
      and exists (select 1 from private.people a where a.id = p.author_id)
      and not private.is_blocked(m.user_id, p.author_id)
      and case when p.community_id is not null then private.can_read_community(m, p.community_id)
               else private.in_audience(m, p.author_id, p.audience, p.company_id, p.branch_id, p.department_id) end
    end, false)
$$;

create function private.can_view_post_id(p_post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.posts p where p.id = p_post and private.can_view_post(private.current_member(), p))
$$;

create function private.can_view_comment(m private.member, c public.comments) returns boolean
language sql stable security definer set search_path = '' as $$
  select c.status = 'published' and c.org_id = m.org_id
    and (c.author_id = m.user_id or (not private.is_blocked(m.user_id, c.author_id)
      and exists (select 1 from private.people a where a.id = c.author_id)))
$$;

create function private.can_view_comment_id(p_comment uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.comments c
    left join public.comments r on r.id = c.parent_id
    where c.id = p_comment and private.can_view_comment(private.current_member(), c)
      and (r.id is null or private.can_view_comment(private.current_member(), r)) and private.can_view_post_id(c.post_id))
$$;

-- Comunidades ----------------------------------------------------------------

create function public.save_community(
  p_id uuid, p_name text, p_description text, p_rules text, p_category public.community_category, p_members_only boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_id uuid;
begin
  if p_id is null then
    perform private.throttle(m.user_id, 'community', 5, '1 day');
    insert into public.communities (org_id, name, description, rules, category, members_only, created_by)
    values (m.org_id, btrim(p_name), btrim(p_description), nullif(btrim(p_rules), ''), p_category, coalesce(p_members_only, false), m.user_id)
    returning id into v_id;
    insert into public.community_members (org_id, community_id, user_id, role) values (m.org_id, v_id, m.user_id, 'admin');
    return v_id;
  end if;
  perform private.require_community_admin(m, p_id);
  -- Abrir o conteúdo exporia o que os participantes escreveram só para o grupo.
  if not coalesce(p_members_only, false) and exists (
    select 1 from public.communities c where c.id = p_id and c.members_only
      and exists (select 1 from public.posts where community_id = p_id)) then
    perform private.fail('AUDIENCE_WIDENED');
  end if;
  update public.communities set name = btrim(p_name), description = btrim(p_description), rules = nullif(btrim(p_rules), ''),
    category = p_category, members_only = coalesce(p_members_only, false)
  where id = p_id;
  return p_id;
end $$;

-- Trava a comunidade: entradas, saídas e trocas de responsável acontecem uma de cada vez.
create function private.require_community_admin(m private.member, p_community uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.communities where id = p_community and org_id = m.org_id and status = 'active' for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  if not exists (select 1 from public.community_members
                 where community_id = p_community and user_id = m.user_id and role = 'admin') then
    perform private.fail('FORBIDDEN');
  end if;
end $$;

create function private.ensure_community_admin(p_community uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.community_members cm join public.users u on u.id = cm.user_id and u.status = 'active'
                 where cm.community_id = p_community and cm.role = 'admin') then
    perform private.fail('LAST_COMMUNITY_ADMIN');
  end if;
end $$;

create function public.set_community_cover(p_community uuid, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_old text;
begin
  perform private.require_community_admin(m, p_community);
  if p_path is not null and not exists (
    select 1 from storage.objects where bucket_id = 'communities' and name = p_path
      and name like m.org_id || '/' || m.user_id || '/%') then
    perform private.fail('INVALID_INPUT');
  end if;
  select cover_path into v_old from public.communities where id = p_community;
  update public.communities set cover_path = p_path where id = p_community;
  return v_old;
end $$;

create function public.join_community(p_community uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  perform 1 from public.communities where id = p_community and org_id = m.org_id and status = 'active' for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  insert into public.community_members (org_id, community_id, user_id) values (m.org_id, p_community, m.user_id)
  on conflict do nothing;
end $$;

create function public.leave_community(p_community uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  perform 1 from public.communities where id = p_community and org_id = m.org_id and status = 'active' for update;
  if not found then perform private.fail('NOT_FOUND'); end if;
  delete from public.community_members where community_id = p_community and user_id = m.user_id;
  perform private.ensure_community_admin(p_community);
end $$;

create function public.set_community_role(p_community uuid, p_user uuid, p_role public.community_role) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  perform private.require_community_admin(m, p_community);
  update public.community_members set role = p_role where community_id = p_community and user_id = p_user;
  if not found then perform private.fail('NOT_FOUND'); end if;
  perform private.ensure_community_admin(p_community);
end $$;

-- Arquivar tira a comunidade do ar sem apagar nada.
create function public.archive_community(p_community uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  perform private.require_community_admin(m, p_community);
  update public.communities set status = 'inactive' where id = p_community;
  perform private.audit(m.org_id, 'community.archived', 'community', p_community,
    (select name from public.communities where id = p_community), m.company_id);
end $$;

-- Quando alguém perde o acesso, as comunidades que só essa pessoa cuidava passam ao participante ativo mais antigo.
-- Sem ninguém para assumir, a comunidade é arquivada.
create function private.succeed_communities() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record; v_heir uuid;
begin
  for c in
    select co.id, co.org_id, co.name from public.communities co
    join public.community_members cm on cm.community_id = co.id and cm.user_id = new.id and cm.role = 'admin'
    where co.status = 'active' order by co.id for update of co
  loop
    continue when exists (
      select 1 from public.community_members cm join public.users u on u.id = cm.user_id and u.status = 'active'
      where cm.community_id = c.id and cm.role = 'admin');
    select cm.user_id into v_heir from public.community_members cm
    join public.users u on u.id = cm.user_id and u.status = 'active'
    where cm.community_id = c.id order by cm.joined_at, cm.user_id limit 1;
    if v_heir is null then
      update public.communities set status = 'inactive' where id = c.id;
    else
      update public.community_members set role = 'admin' where community_id = c.id and user_id = v_heir;
    end if;
    perform private.audit(c.org_id, case when v_heir is null then 'community.archived' else 'community.succeeded' end,
      'community', c.id, c.name);
  end loop;
  return null;
end $$;
create trigger users_succeed_communities after update of status on public.users
  for each row when (old.status = 'active' and new.status <> 'active') execute function private.succeed_communities();

create function private.community_json(m private.member, c public.communities) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'description', c.description, 'category', c.category,
    'cover', c.cover_path, 'members_only', c.members_only,
    'members', (select count(*) from public.community_members cm join private.people p on p.id = cm.user_id where cm.community_id = c.id),
    'faces', (select coalesce(jsonb_agg(f.j), '[]') from (
      select jsonb_build_object('id', p.id, 'name', p.display_name, 'avatar', p.avatar_path) as j
      from public.community_members cm join private.people p on p.id = cm.user_id
      where cm.community_id = c.id and not private.is_blocked(m.user_id, p.id)
      order by cm.joined_at limit 4) f),
    'role', (select role from public.community_members where community_id = c.id and user_id = m.user_id))
$$;

create function public.list_communities(
  p_query text default null, p_category public.community_category default null, p_mine boolean default false, p_limit int default 60
) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.community_json(row(m.*)::private.member, c.c) order by c.mine desc, c.name), '[]')
  from private.current_member() m cross join lateral (
    select x as c, x.name, private.is_community_member(x.id, m.user_id) as mine from public.communities x
    where x.org_id = m.org_id and x.status = 'active'
      and (p_category is null or x.category = p_category)
      and (not coalesce(p_mine, false) or private.is_community_member(x.id, m.user_id))
      and (private.norm(p_query) = '' or position(private.norm(p_query) in private.norm(x.name || ' ' || x.description)) > 0)
    order by 3 desc, x.name limit least(greatest(p_limit, 1), 100)
  ) c
$$;

create function public.get_community(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.community_json(row(m.*)::private.member, c) || jsonb_build_object(
    'rules', c.rules, 'created_at', c.created_at, 'readable', private.can_read_community(row(m.*)::private.member, c.id),
    'people', (select coalesce(jsonb_agg(x.j), '[]') from (
      select private.person_json(p.id) || jsonb_build_object('role', cm.role) as j
      from public.community_members cm join private.people p on p.id = cm.user_id
      where cm.community_id = c.id and not private.is_blocked(m.user_id, p.id)
      order by cm.role, p.display_name limit 200) x))
  from private.current_member() m join public.communities c on c.id = p_id and c.org_id = m.org_id and c.status = 'active'
$$;

-- Publicações ----------------------------------------------------------------

-- p_request vem da tela e impede que um clique duplo ou uma nova tentativa publique duas vezes.
create function public.create_post(
  p_request uuid, p_space public.post_space, p_kind public.post_kind, p_body text, p_audience public.audience,
  p_community uuid default null, p_media jsonb default '[]', p_shared uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m private.member := private.require_member();
  v_id uuid;
  v_root public.posts;
  v_audience public.audience := case when p_community is null then p_audience else 'community' end;
begin
  select id into v_id from public.posts where author_id = m.user_id and request_id = p_request;
  if v_id is not null then return v_id; end if;
  if jsonb_typeof(p_media) is distinct from 'array' or jsonb_array_length(p_media) > 4
     or (btrim(coalesce(p_body, '')) = '' and jsonb_array_length(p_media) = 0 and p_shared is null)
     or (p_community is null and v_audience = 'community')
     or (v_audience = 'branch' and m.branch_id is null) or (v_audience = 'department' and m.department_id is null) then
    perform private.fail('INVALID_INPUT');
  end if;
  if p_community is not null and not exists (
    select 1 from public.communities c join public.community_members cm on cm.community_id = c.id and cm.user_id = m.user_id
    where c.id = p_community and c.status = 'active') then
    perform private.fail('FORBIDDEN');
  end if;
  if p_shared is not null then
    select * into v_root from public.posts where id = p_shared;
    -- Compartilhar um compartilhamento aponta para o original.
    if v_root.shared_post_id is not null and private.can_view_post(m, v_root) then
      select * into v_root from public.posts where id = v_root.shared_post_id;
    end if;
    if v_root.id is null or v_root.status <> 'published' or not private.can_view_post(m, v_root) then
      perform private.fail('NOT_FOUND');
    end if;
  end if;
  perform private.throttle(m.user_id, 'post', 30, '1 hour');

  insert into public.posts (org_id, author_id, company_id, branch_id, department_id, community_id, shared_post_id,
                            space, kind, body, audience, request_id)
  values (m.org_id, m.user_id, m.company_id, m.branch_id, m.department_id, p_community, v_root.id,
          p_space, p_kind, btrim(coalesce(p_body, '')), v_audience, p_request)
  on conflict (author_id, request_id) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.posts where author_id = m.user_id and request_id = p_request;
    return v_id;
  end if;

  insert into public.post_media (org_id, post_id, position, path, width, height, alt)
  select m.org_id, v_id, x.ord - 1, x.item ->> 'path', (x.item ->> 'width')::int, (x.item ->> 'height')::int,
         nullif(btrim(x.item ->> 'alt'), '')
  from jsonb_array_elements(p_media) with ordinality as x(item, ord)
  join storage.objects o on o.bucket_id = 'posts' and o.name = x.item ->> 'path'
    and o.name like m.org_id || '/' || m.user_id || '/%';
  if (select count(*) from public.post_media where post_id = v_id) <> jsonb_array_length(p_media) then
    perform private.fail('INVALID_INPUT');
  end if;
  return v_id;
end $$;

create function public.edit_post(p_id uuid, p_body text, p_audience public.audience) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v public.posts;
begin
  select * into v from public.posts where id = p_id and author_id = m.user_id and status in ('published', 'hidden') for update;
  if v.id is null then perform private.fail('NOT_FOUND'); end if;
  if (btrim(coalesce(p_body, '')) = '' and v.shared_post_id is null and not exists (select 1 from public.post_media where post_id = p_id))
     or (v.community_id is null and p_audience = 'community')
     or (p_audience = 'branch' and v.branch_id is null) or (p_audience = 'department' and v.department_id is null) then
    perform private.fail('INVALID_INPUT');
  end if;
  if btrim(coalesce(p_body, '')) <> v.body then
    insert into public.post_revisions (org_id, post_id, body) values (v.org_id, v.id, v.body);
    update public.posts set body = btrim(coalesce(p_body, '')), edited_at = now() where id = p_id;
  end if;
  if v.community_id is null then update public.posts set audience = p_audience where id = p_id; end if;
end $$;

-- O autor guarda, volta a mostrar ou exclui. O que a moderação retirou não volta por aqui.
create function public.set_post_status(p_id uuid, p_status public.content_status) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  if p_status not in ('published', 'hidden', 'deleted') then perform private.fail('INVALID_INPUT'); end if;
  update public.posts set status = p_status
  where id = p_id and author_id = m.user_id and status in ('published', 'hidden');
  if not found then perform private.fail('NOT_FOUND'); end if;
end $$;

create function private.require_post(m private.member, p_post uuid) returns public.posts
language plpgsql stable security definer set search_path = '' as $$
declare v public.posts;
begin
  select * into v from public.posts where id = p_post;
  if v.id is null or not private.can_view_post(m, v) then perform private.fail('NOT_FOUND'); end if;
  return v;
end $$;

-- p_kind nulo retira a reação.
create function public.react(p_post uuid, p_kind public.reaction_kind) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  if p_kind is null then
    delete from public.reactions where post_id = p_post and user_id = m.user_id;
    return;
  end if;
  perform private.require_post(m, p_post);
  perform private.throttle(m.user_id, 'react', 120, '10 minutes');
  insert into public.reactions (org_id, post_id, user_id, kind) values (m.org_id, p_post, m.user_id, p_kind)
  on conflict (post_id, user_id) do update set kind = excluded.kind;
end $$;

create function public.save_post(p_post uuid, p_save boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  if not p_save then
    delete from public.saved_posts where post_id = p_post and user_id = m.user_id;
    return;
  end if;
  perform private.require_post(m, p_post);
  insert into public.saved_posts (org_id, user_id, post_id) values (m.org_id, m.user_id, p_post) on conflict do nothing;
end $$;

create function private.comment_json(m private.member, c public.comments) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'parent_id', c.parent_id, 'body', c.body, 'created_at', c.created_at,
    'author', private.person_json(c.author_id), 'mine', c.author_id = m.user_id,
    'likes', (select count(*) from public.comment_reactions where comment_id = c.id),
    'liked', exists (select 1 from public.comment_reactions where comment_id = c.id and user_id = m.user_id))
$$;

create function public.add_comment(p_post uuid, p_parent uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_parent public.comments; v public.comments;
begin
  if (private.require_post(m, p_post)).status <> 'published' then perform private.fail('INVALID_STATE'); end if;
  if p_parent is not null then
    select * into v_parent from public.comments where id = p_parent and post_id = p_post;
    if v_parent.id is null or not private.can_view_comment(m, v_parent) then perform private.fail('NOT_FOUND'); end if;
  end if;
  perform private.throttle(m.user_id, 'comment', 60, '10 minutes');
  -- Resposta de resposta fica no mesmo nível, para a conversa continuar legível no celular.
  insert into public.comments (org_id, post_id, author_id, parent_id, body)
  values (m.org_id, p_post, m.user_id, coalesce(v_parent.parent_id, v_parent.id), btrim(p_body)) returning * into v;
  return private.comment_json(m, v);
end $$;

create function public.delete_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member();
begin
  update public.comments set status = 'deleted' where id = p_id and author_id = m.user_id and status = 'published';
  if not found then perform private.fail('NOT_FOUND'); end if;
end $$;

create function public.like_comment(p_id uuid, p_like boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v public.comments;
begin
  if not p_like then
    delete from public.comment_reactions where comment_id = p_id and user_id = m.user_id;
    return;
  end if;
  select * into v from public.comments where id = p_id;
  if v.id is null or not private.can_view_comment(m, v) then perform private.fail('NOT_FOUND'); end if;
  perform private.require_post(m, v.post_id);
  perform private.throttle(m.user_id, 'react', 120, '10 minutes');
  insert into public.comment_reactions (org_id, comment_id, user_id) values (m.org_id, p_id, m.user_id) on conflict do nothing;
end $$;

-- Respostas a um comentário que saiu do ar saem junto.
create function public.post_comments(p_post uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.comment_json(row(m.*)::private.member, c) order by c.created_at, c.id), '[]')
  from private.current_member() m
  join public.posts p on p.id = p_post and private.can_view_post(row(m.*)::private.member, p)
  join public.comments c on c.post_id = p.id and private.can_view_comment(row(m.*)::private.member, c)
  where c.parent_id is null or exists (
    select 1 from public.comments r where r.id = c.parent_id and private.can_view_comment(row(m.*)::private.member, r))
$$;

create function private.post_json(m private.member, p public.posts, p_nested boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'author', private.person_json(p.author_id), 'mine', p.author_id = m.user_id,
    'space', p.space, 'kind', p.kind, 'body', p.body, 'audience', p.audience, 'status', p.status,
    'created_at', p.created_at, 'edited', p.edited_at is not null,
    'community', (select jsonb_build_object('id', c.id, 'name', c.name, 'members_only', c.members_only)
                  from public.communities c where c.id = p.community_id),
    'media', (select coalesce(jsonb_agg(jsonb_build_object('path', x.path, 'width', x.width, 'height', x.height, 'alt', x.alt)
              order by x.position), '[]') from public.post_media x where x.post_id = p.id))
  || case when p_nested then '{}'::jsonb else jsonb_build_object(
    'reactions', (select coalesce(jsonb_object_agg(r.kind, r.n), '{}') from (
      select kind, count(*) as n from public.reactions where post_id = p.id group by kind) r),
    'my_reaction', (select kind from public.reactions where post_id = p.id and user_id = m.user_id),
    'saved', exists (select 1 from public.saved_posts where post_id = p.id and user_id = m.user_id),
    'comments', (select count(*) from public.comments c left join public.comments r on r.id = c.parent_id
      where c.post_id = p.id and private.can_view_comment(m, c) and (r.id is null or private.can_view_comment(m, r))),
    'is_share', p.shared_post_id is not null,
    -- Nulo quando quem lê não alcança o original ou ele deixou de existir.
    'shared', (select private.post_json(m, s, true) from public.posts s
               where s.id = p.shared_post_id and s.status = 'published' and private.can_view_post(m, s))) end
$$;

create function public.get_post(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.post_json(row(m.*)::private.member, p) from private.current_member() m
  join public.posts p on p.id = p_id and private.can_view_post(row(m.*)::private.member, p)
$$;

-- Uma consulta para todas as visões. Cursor por data e id: publicações novas não repetem nem pulam itens.
create function public.feed(
  p_space public.post_space default null, p_author uuid default null, p_community uuid default null,
  p_saved boolean default false, p_before timestamptz default null, p_before_id uuid default null, p_limit int default 10
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m private.member := private.require_member();
  v_limit int := least(greatest(coalesce(p_limit, 10), 1), 30);
  v_rows jsonb;
begin
  select coalesce(jsonb_agg(private.post_json(m, x.p) order by (x.p).created_at desc, (x.p).id desc), '[]') into v_rows
  from (
    select p from public.posts p
    where p.org_id = m.org_id and p.status in ('published', 'hidden')
      and (p.status = 'published' or p_author = m.user_id)
      and (p_space is null or p.space = p_space)
      and (p_author is null or p.author_id = p_author)
      and (p_community is null or p.community_id = p_community)
      and (not coalesce(p_saved, false) or exists (select 1 from public.saved_posts s where s.post_id = p.id and s.user_id = m.user_id))
      -- No feed geral entram só as comunidades de que a pessoa participa.
      and (p.community_id is null or p_community is not null or p_author is not null or coalesce(p_saved, false)
           or private.is_community_member(p.community_id, m.user_id))
      and (p_before is null or (p.created_at, p.id) < (p_before, p_before_id))
      and private.can_view_post(m, p)
    order by p.created_at desc, p.id desc limit v_limit + 1
  ) x;
  return jsonb_build_object(
    'posts', case when jsonb_array_length(v_rows) > v_limit then v_rows - v_limit else v_rows end,
    'next', case when jsonb_array_length(v_rows) > v_limit
      then jsonb_build_object('at', v_rows -> (v_limit - 1) -> 'created_at', 'id', v_rows -> (v_limit - 1) -> 'id') end);
end $$;

-- Sugestões usam só o que a pessoa e os colegas declararam e deixaram visível, e comunidades em comum.
create function public.suggestions() returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as materialized (select * from private.current_member() x where x.user_id is not null),
  common as (
    select ui.user_id, 'interest' as source, i.name from m
    join public.user_interests mine on mine.user_id = m.user_id
    join public.user_interests ui on ui.interest_id = mine.interest_id and ui.user_id <> m.user_id
    join public.interests i on i.id = ui.interest_id
    join private.people p on p.id = ui.user_id
    where private.in_audience(row(m.*)::private.member, p.id, p.personal, p.company_id, p.branch_id, p.department_id)
    union all
    select us.user_id, 'skill', s.name from m
    join public.user_skills mine on mine.user_id = m.user_id
    join public.user_skills us on us.skill_id = mine.skill_id and us.user_id <> m.user_id
    join public.skills s on s.id = us.skill_id
    join private.people p on p.id = us.user_id
    where private.in_audience(row(m.*)::private.member, p.id, p.professional, p.company_id, p.branch_id, p.department_id)
    union all
    select cm.user_id, 'community', c.name from m
    join public.community_members mine on mine.user_id = m.user_id
    join public.community_members cm on cm.community_id = mine.community_id and cm.user_id <> m.user_id
    join public.communities c on c.id = cm.community_id and c.status = 'active'
  ),
  ranked as (
    select user_id, count(*) as n, (array_agg(distinct name))[1:3] as names from common group by user_id
  )
  select jsonb_build_object(
    'people', (select coalesce(jsonb_agg(x.j), '[]') from (
      select private.person_json(p.id) || jsonb_build_object('common', to_jsonb(r.names)) as j
      from ranked r join private.people p on p.id = r.user_id
      where not private.is_blocked(m.user_id, p.id)
        and not exists (select 1 from public.follows f where f.follower_id = m.user_id and f.followed_id = p.id)
      order by r.n desc, p.display_name limit 4) x),
    'communities', (select coalesce(jsonb_agg(x.j), '[]') from (
      select private.community_json(row(m.*)::private.member, c) as j from public.communities c
      where c.org_id = m.org_id and c.status = 'active' and not private.is_community_member(c.id, m.user_id)
      order by (exists (select 1 from public.user_interests ui join public.interests i on i.id = ui.interest_id
                        where ui.user_id = m.user_id and position(i.slug in private.norm(c.name || ' ' || c.description)) > 0)) desc,
        c.created_at desc limit 3) x))
  from m
$$;

-- Denúncias e moderação ------------------------------------------------------

create function public.report_content(
  p_type public.report_target, p_id uuid, p_reason public.report_reason, p_details text
) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_owner uuid; v_text text; v_comment public.comments;
begin
  case p_type
    when 'post' then
      v_owner := (private.require_post(m, p_id)).author_id;
      select body || coalesce((select E'\n[' || count(*) || ' foto(s)]' from public.post_media where post_id = p_id having count(*) > 0), '')
        into v_text from public.posts where id = p_id;
    when 'comment' then
      select * into v_comment from public.comments where id = p_id;
      if v_comment.id is null or not private.can_view_comment(m, v_comment) then perform private.fail('NOT_FOUND'); end if;
      perform private.require_post(m, v_comment.post_id);
      v_owner := v_comment.author_id; v_text := v_comment.body;
    when 'community' then
      select created_by, concat_ws(E'\n', name, description, rules) into v_owner, v_text
      from public.communities where id = p_id and org_id = m.org_id and status = 'active';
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

-- Fila de denúncias. Quem é parte no caso não aparece para si mesmo.
create function public.moderation_queue(p_open boolean default true) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_companies uuid[] := private.permitted_companies('content.moderate');
begin
  if cardinality(v_companies) = 0 then perform private.fail('FORBIDDEN'); end if;
  return (select coalesce(jsonb_agg(x.j), '[]') from (
    select jsonb_build_object('id', r.id, 'target_type', r.target_type, 'target_id', r.target_id, 'reason', r.reason,
      'details', r.details, 'evidence', r.evidence, 'status', r.status, 'created_at', r.created_at, 'decided_at', r.decided_at,
      'justification', r.justification, 'owner', o.full_name, 'reporter', w.full_name,
      'media', case when r.target_type = 'post' then (select coalesce(jsonb_agg(pm.path order by pm.position), '[]')
                 from public.post_media pm where pm.post_id = r.target_id) else '[]' end) as j
    from public.reports r
    join public.users ou on ou.id = r.target_owner_id join public.employee_roster o on o.id = ou.roster_id
    join public.users wu on wu.id = r.reporter_id join public.employee_roster w on w.id = wu.roster_id
    where r.org_id = m.org_id and r.company_id = any (v_companies) and m.user_id not in (r.target_owner_id, r.reporter_id)
      and (r.status in ('open', 'in_review')) = p_open
    order by case when p_open then r.created_at end, r.decided_at desc limit 100) x);
end $$;

-- A decisão vale para todas as denúncias abertas sobre o mesmo conteúdo.
create function public.decide_report(p_id uuid, p_remove boolean, p_justification text) returns void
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
select b, b, false, 5242880, array['image/webp'] from unnest(array['avatars', 'posts', 'communities']) b
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Cada arquivo segue quem o usa. Um arquivo enviado e ainda não publicado só é visto por quem enviou.
create function private.can_read_file(p_bucket text, p_name text) returns boolean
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
        else false end))
$$;
create function private.can_write_file(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.current_member() m where m.user_id is not null
    and p_name ~ ('^' || m.org_id || '/' || m.user_id || '/[0-9a-f-]{36}\.webp$'))
$$;
-- Foto de publicação que ainda existe não pode ser apagada por fora, para não sumir com a evidência de uma denúncia.
create function private.can_delete_file(p_bucket text, p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_write_file(p_name) and not (p_bucket = 'posts' and exists (select 1 from public.post_media where path = p_name))
$$;

create policy flow_files_read on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'posts', 'communities') and private.can_read_file(bucket_id, name));
create policy flow_files_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'posts', 'communities') and private.can_write_file(name));
create policy flow_files_delete on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'posts', 'communities') and private.can_delete_file(bucket_id, name));

-- RLS ------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['communities','community_members','posts','post_revisions','post_media','comments','reactions',
    'comment_reactions','saved_posts','reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy communities_read on public.communities for select to authenticated
  using (org_id = (select private.current_org()) and status = 'active');
create policy community_members_own on public.community_members for select to authenticated
  using (org_id = (select private.current_org()) and user_id = (select auth.uid()));
create policy posts_read on public.posts for select to authenticated
  using (org_id = (select private.current_org()) and private.can_view_post_id(id));
create policy post_revisions_own on public.post_revisions for select to authenticated
  using (org_id = (select private.current_org())
    and exists (select 1 from public.posts p where p.id = post_id and p.author_id = (select auth.uid())));
create policy post_media_read on public.post_media for select to authenticated
  using (org_id = (select private.current_org()) and private.can_view_post_id(post_id));
create policy comments_read on public.comments for select to authenticated
  using (org_id = (select private.current_org()) and private.can_view_comment_id(id));
create policy reactions_own on public.reactions for select to authenticated
  using (org_id = (select private.current_org()) and user_id = (select auth.uid()));
create policy comment_reactions_own on public.comment_reactions for select to authenticated
  using (org_id = (select private.current_org()) and user_id = (select auth.uid()));
create policy saved_posts_own on public.saved_posts for select to authenticated
  using (org_id = (select private.current_org()) and user_id = (select auth.uid()));
-- Ninguém lê denúncias pela tabela. Quem modera usa public.moderation_queue.
create policy reports_none on public.reports for select to authenticated using (false);

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
grant execute on function
  private.current_member(), private.current_org(), private.has_permission(text, uuid), private.permitted_companies(text),
  private.can_view_post_id(uuid), private.can_view_comment_id(uuid), private.can_read_file(text, text),
  private.can_write_file(text), private.can_delete_file(text, text)
to authenticated;
grant execute on function
  public.save_my_professional(text[], jsonb, boolean, text, public.audience), public.save_my_personal(jsonb, public.audience),
  public.save_my_privacy(public.audience, public.audience, boolean), public.set_my_avatar(text),
  public.follow_user(uuid, boolean), public.block_user(uuid, boolean), public.my_blocks(), public.get_profile(uuid),
  public.my_profile(), public.search_people(text, uuid, boolean, text, uuid, int), public.tag_suggestions(),
  public.save_community(uuid, text, text, text, public.community_category, boolean), public.set_community_cover(uuid, text),
  public.join_community(uuid), public.leave_community(uuid), public.set_community_role(uuid, uuid, public.community_role),
  public.archive_community(uuid), public.list_communities(text, public.community_category, boolean, int), public.get_community(uuid),
  public.create_post(uuid, public.post_space, public.post_kind, text, public.audience, uuid, jsonb, uuid),
  public.edit_post(uuid, text, public.audience), public.set_post_status(uuid, public.content_status),
  public.react(uuid, public.reaction_kind), public.save_post(uuid, boolean), public.add_comment(uuid, uuid, text),
  public.delete_comment(uuid), public.like_comment(uuid, boolean), public.post_comments(uuid), public.get_post(uuid),
  public.feed(public.post_space, uuid, uuid, boolean, timestamptz, uuid, int), public.suggestions(),
  public.report_content(public.report_target, uuid, public.report_reason, text), public.moderation_queue(boolean),
  public.decide_report(uuid, boolean, text)
to authenticated;
