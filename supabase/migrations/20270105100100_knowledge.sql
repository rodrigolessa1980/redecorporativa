-- FLOW Connect · Fase 2 · Dúvidas, soluções e base de conhecimento inicial.

-- Busca ----------------------------------------------------------------------

-- Sem acento e com o plural de "ão" reduzido ao singular, para "soluções" e "solucao" se encontrarem.
create function private.search_text(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(private.norm(p), '[oa]es\M', 'ao', 'g')
$$;
create function private.search_doc(p_title text, p_tags text[], p_body text) returns tsvector
language sql immutable set search_path = '' as $$
  select setweight(to_tsvector('pg_catalog.portuguese', private.search_text(p_title || ' ' || array_to_string(p_tags, ' '))), 'A')
      || setweight(to_tsvector('pg_catalog.portuguese', private.search_text(p_body)), 'B')
$$;
create function private.search_lexemes(p text) returns text[]
language sql immutable set search_path = '' as $$
  select tsvector_to_array(to_tsvector('pg_catalog.portuguese', private.search_text(p)))
$$;
create function private.search_any(p_lexemes text[]) returns tsquery
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(quote_literal(l), ' | '), '')::tsquery from unnest(p_lexemes) l
$$;
-- Uma ou duas palavras precisam aparecer todas. Em uma pergunta mais longa, basta a metade.
create function private.search_hit(p_doc tsvector, p_lexemes text[]) returns boolean
language sql immutable set search_path = '' as $$
  select count(*) >= case when cardinality(p_lexemes) <= 2 then cardinality(p_lexemes) else ceil(cardinality(p_lexemes) / 2.0) end
  from unnest(p_lexemes) l where l = any (tsvector_to_array(p_doc))
$$;

-- Sugestão enquanto a pessoa escreve: um terço das palavras basta, porque ela ignora o que não servir.
create function private.search_hint(p_doc tsvector, p_lexemes text[]) returns boolean
language sql immutable set search_path = '' as $$
  select count(*) >= ceil(cardinality(p_lexemes) / 3.0) from unnest(p_lexemes) l where l = any (tsvector_to_array(p_doc))
$$;

-- Até 8 assuntos, sem repetir nem por acento.
create function private.clean_tags(p text[]) returns text[]
language plpgsql immutable set search_path = '' as $$
declare v text[];
begin
  select coalesce(array_agg(x.t order by x.pos), '{}') into v from (
    select distinct on (private.norm(t)) btrim(t) as t, pos from unnest(p) with ordinality as u(t, pos)
    where btrim(coalesce(t, '')) <> '' order by private.norm(t), pos) x;
  if cardinality(v) > 8 or exists (select 1 from unnest(v) t where char_length(t) not between 2 and 40) then
    perform private.fail('INVALID_INPUT');
  end if;
  return v;
end $$;

-- Tabelas --------------------------------------------------------------------

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  author_id uuid not null,
  -- Onde o autor estava ao perguntar. Define a audiência e qual curador alcança a dúvida.
  company_id uuid not null,
  branch_id uuid,
  department_id uuid,
  audience public.audience not null check (audience not in ('community', 'only_me')),
  -- Área de que a dúvida trata, que pode ser outra.
  about_company_id uuid,
  about_department_id uuid,
  title text not null check (char_length(title) between 10 and 160),
  problem text not null check (char_length(problem) between 20 and 5000),
  context text check (char_length(context) <= 3000),
  category public.knowledge_category not null,
  tags text[] not null default '{}',
  assignee_id uuid,
  stage public.question_stage not null default 'open',
  accepted_answer_id uuid,
  status public.content_status not null default 'published',
  request_id uuid not null,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  search tsvector generated always as (private.search_doc(title, tags, problem || ' ' || coalesce(context, ''))) stored,
  unique (org_id, id),
  unique (author_id, request_id),
  check (stage <> 'solved' or accepted_answer_id is not null),
  check (accepted_answer_id is null or stage in ('solved', 'archived')),
  check (about_department_id is null or about_company_id is not null),
  foreign key (org_id, author_id) references public.users (org_id, id) on delete restrict,
  foreign key (org_id, assignee_id) references public.users (org_id, id) on delete restrict,
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, about_company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, about_company_id, about_department_id) references public.departments (org_id, company_id, id) on delete restrict
);
create index questions_list_idx on public.questions (org_id, created_at desc, id desc) where status = 'published';
create index questions_author_idx on public.questions (author_id);
create index questions_assignee_idx on public.questions (assignee_id) where assignee_id is not null;
create index questions_search_idx on public.questions using gin (search);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  question_id uuid not null,
  -- Preenchido quando a resposta complementa outra.
  parent_id uuid,
  author_id uuid not null,
  kind public.answer_kind not null default 'solution',
  body text not null check (char_length(btrim(body)) between 2 and 8000),
  status public.content_status not null default 'published',
  request_id uuid not null,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, id),
  unique (question_id, id),
  unique (author_id, request_id),
  foreign key (org_id, question_id) references public.questions (org_id, id) on delete cascade,
  foreign key (org_id, author_id) references public.users (org_id, id) on delete restrict,
  foreign key (question_id, parent_id) references public.answers (question_id, id) on delete cascade
);
create index answers_question_idx on public.answers (question_id, created_at);
-- A solução aceita é sempre uma resposta desta mesma dúvida: o par é conferido pelo banco.
alter table public.questions add constraint questions_accepted_fkey
  foreign key (id, accepted_answer_id) references public.answers (question_id, id) on delete restrict;

create table public.answer_supports (
  org_id uuid not null,
  answer_id uuid not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (answer_id, user_id),
  foreign key (org_id, answer_id) references public.answers (org_id, id) on delete cascade,
  foreign key (org_id, user_id) references public.users (org_id, id) on delete cascade
);

-- Texto anterior de dúvidas e respostas editadas.
create table public.question_revisions (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  question_id uuid not null,
  answer_id uuid,
  content jsonb not null,
  replaced_at timestamptz not null default now(),
  foreign key (org_id, question_id) references public.questions (org_id, id) on delete cascade,
  foreign key (question_id, answer_id) references public.answers (question_id, id) on delete cascade
);
create index question_revisions_idx on public.question_revisions (question_id);

create table public.question_files (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  question_id uuid not null,
  answer_id uuid,
  position smallint not null check (position between 0 and 3),
  path text not null unique,
  name text not null check (char_length(name) between 1 and 120),
  mime text not null,
  size integer not null check (size > 0),
  width integer check (width between 1 and 10000),
  height integer check (height between 1 and 10000),
  alt text check (char_length(alt) <= 200),
  unique nulls not distinct (question_id, answer_id, position),
  foreign key (org_id, question_id) references public.questions (org_id, id) on delete cascade,
  foreign key (question_id, answer_id) references public.answers (question_id, id) on delete cascade
);

create table public.knowledge_articles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  -- Com dúvida de origem, a audiência é sempre a dela, relida a cada consulta. Sem origem, é a daqui.
  question_id uuid unique,
  answer_id uuid,
  audience public.audience check (audience in ('organization', 'company', 'branch', 'department')),
  company_id uuid not null,
  branch_id uuid,
  department_id uuid,
  about_company_id uuid,
  about_department_id uuid,
  author_id uuid not null,
  title text not null check (char_length(title) between 10 and 160),
  problem text not null check (char_length(problem) between 20 and 8100),
  solution text not null check (char_length(btrim(solution)) between 2 and 20000),
  category public.knowledge_category not null,
  tags text[] not null default '{}',
  version integer not null default 1 check (version > 0),
  state public.article_state not null default 'current',
  reviewed_at timestamptz not null default now(),
  next_review_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search tsvector generated always as (private.search_doc(title, tags, problem || ' ' || solution)) stored,
  unique (org_id, id),
  check ((question_id is null) = (audience is not null)),
  check ((question_id is null) = (answer_id is null)),
  check (about_department_id is null or about_company_id is not null),
  foreign key (org_id, question_id) references public.questions (org_id, id) on delete restrict,
  foreign key (question_id, answer_id) references public.answers (question_id, id) on delete restrict,
  foreign key (org_id, author_id) references public.users (org_id, id) on delete restrict,
  foreign key (org_id, company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, about_company_id) references public.companies (org_id, id) on delete restrict,
  foreign key (org_id, about_company_id, about_department_id) references public.departments (org_id, company_id, id) on delete restrict
);
create index knowledge_articles_list_idx on public.knowledge_articles (org_id, updated_at desc);
create index knowledge_articles_search_idx on public.knowledge_articles using gin (search);
create trigger touch_updated_at before update on public.knowledge_articles
  for each row execute function private.touch_updated_at();

create table public.article_versions (
  org_id uuid not null,
  article_id uuid not null,
  version integer not null,
  title text not null,
  problem text not null,
  solution text not null,
  note text check (char_length(note) <= 300),
  editor_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (article_id, version),
  foreign key (org_id, article_id) references public.knowledge_articles (org_id, id) on delete cascade,
  foreign key (org_id, editor_id) references public.users (org_id, id) on delete restrict
);

-- Mudanças de situação com quem, quando e por quê. Serve a qualquer módulo com etapas.
create table public.workflow_history (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id) on delete restrict,
  target_type text not null check (target_type in ('question', 'article')),
  target_id uuid not null,
  from_state text,
  to_state text not null,
  note text check (char_length(note) <= 500),
  actor_id uuid,
  created_at timestamptz not null default now(),
  foreign key (org_id, actor_id) references public.users (org_id, id) on delete restrict
);
create index workflow_history_target_idx on public.workflow_history (target_type, target_id, id);

insert into public.permissions (key, label, description) values
  ('knowledge.curate', 'Cuidar do conhecimento', 'Validar soluções e publicar, revisar ou arquivar artigos da base de conhecimento.');
insert into public.roles (org_id, key, name, description) values
  (null, 'curador', 'Curador de conhecimento', 'Valida soluções e mantém a base de conhecimento em dia, dentro do seu escopo.');
insert into public.role_permissions (role_id, permission_key)
select id, 'knowledge.curate' from public.roles where org_id is null and key in ('curador', 'administrador');

-- Autorização ----------------------------------------------------------------

-- Audiência da dúvida. Diferente do feed, o conteúdo continua quando o autor deixa a empresa: é conhecimento do grupo.
create function private.question_reaches(m private.member, q public.questions) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(m.user_id is not null and q.org_id = m.org_id and q.status = 'published'
    and private.in_audience(m, q.author_id, q.audience, q.company_id, q.branch_id, q.department_id), false)
$$;
create function private.can_open_question(m private.member, q public.questions) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.question_reaches(m, q) and not private.is_blocked(m.user_id, q.author_id)
$$;
create function private.can_open_question_id(p_question uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.questions q where q.id = p_question and private.can_open_question(private.current_member(), q))
$$;

-- Só a resposta em si e a que ela complementa. Quem chama confere também a dúvida.
create function private.can_see_answer(m private.member, a public.answers) returns boolean
language sql stable security definer set search_path = '' as $$
  select a.org_id = m.org_id and a.status = 'published' and not private.is_blocked(m.user_id, a.author_id)
    and (a.parent_id is null or exists (select 1 from public.answers p
      where p.id = a.parent_id and p.status = 'published' and not private.is_blocked(m.user_id, p.author_id)))
$$;
create function private.can_open_answer_id(p_answer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.answers a where a.id = p_answer
    and private.can_see_answer(private.current_member(), a) and private.can_open_question_id(a.question_id))
$$;

-- Autor, responsável indicado ou curador com alcance na empresa da dúvida. Nenhum deles ganha leitura por isso.
create function private.can_handle_question(m private.member, q public.questions) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_open_question(m, q) and (m.user_id in (q.author_id, q.assignee_id) is true
    or private.has_permission('knowledge.curate', q.company_id))
$$;

create function private.can_curate_article(m private.member, a public.knowledge_articles) returns boolean
language sql stable security definer set search_path = '' as $$
  select a.org_id = m.org_id and (private.has_permission('knowledge.curate', a.company_id)
    or exists (select 1 from public.questions q where q.id = a.question_id and q.assignee_id = m.user_id))
$$;
-- O artigo nunca alcança mais gente do que a fonte. Bloqueio esconde a pessoa, não o conhecimento.
create function private.can_open_article(m private.member, a public.knowledge_articles) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(m.user_id is not null and a.org_id = m.org_id and a.state <> 'removed'
    and (a.state <> 'archived' or private.can_curate_article(m, a))
    and case when a.question_id is null then private.in_audience(m, a.author_id, a.audience, a.company_id, a.branch_id, a.department_id)
             else exists (select 1 from public.questions q where q.id = a.question_id and private.question_reaches(m, q)) end, false)
$$;
create function private.can_open_article_id(p_article uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.knowledge_articles a where a.id = p_article and private.can_open_article(private.current_member(), a))
$$;

-- Trava a dúvida: aceitar, reabrir e responder acontecem um de cada vez.
create function private.lock_question(m private.member, p_id uuid, p_handle boolean) returns public.questions
language plpgsql security definer set search_path = '' as $$
declare q public.questions;
begin
  select * into q from public.questions where id = p_id for update;
  if q.id is null or not private.can_open_question(m, q) then perform private.fail('NOT_FOUND'); end if;
  if p_handle and not private.can_handle_question(m, q) then perform private.fail('FORBIDDEN'); end if;
  return q;
end $$;

create function private.log_step(m private.member, p_type text, p_id uuid, p_from text, p_to text, p_note text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.workflow_history (org_id, target_type, target_id, from_state, to_state, note, actor_id)
  values (m.org_id, p_type, p_id, p_from, p_to, nullif(btrim(p_note), ''), m.user_id)
$$;

create function private.reason(p text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if char_length(btrim(coalesce(p, ''))) < 5 then perform private.fail('REASON_REQUIRED'); end if;
  return btrim(p);
end $$;

-- Dúvidas --------------------------------------------------------------------

-- O responsável precisa alcançar a dúvida por conta própria: indicar alguém não abre o conteúdo a essa pessoa.
create function private.check_assignee(q public.questions) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if q.assignee_id is not null and not exists (
    select 1 from private.people p where p.id = q.assignee_id
      and private.can_open_question(row(p.id, p.org_id, null, p.company_id, p.branch_id, p.department_id)::private.member, q)) then
    perform private.fail('ASSIGNEE_OUTSIDE');
  end if;
end $$;

create function private.attach_files(m private.member, p_question uuid, p_answer uuid, p_files jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_files jsonb := coalesce(p_files, '[]');
begin
  if jsonb_typeof(v_files) <> 'array' or jsonb_array_length(v_files) > 4 then perform private.fail('INVALID_INPUT'); end if;
  -- Tipo e tamanho vêm do arquivo guardado, não do que o cliente declara.
  insert into public.question_files (org_id, question_id, answer_id, position, path, name, mime, size, width, height, alt)
  select m.org_id, p_question, p_answer, x.ord - 1, o.name, btrim(x.f ->> 'name'), o.metadata ->> 'mimetype', (o.metadata ->> 'size')::int,
    (x.f ->> 'width')::int, (x.f ->> 'height')::int, nullif(btrim(x.f ->> 'alt'), '')
  from jsonb_array_elements(v_files) with ordinality as x(f, ord)
  join storage.objects o on o.bucket_id = 'documents' and o.name = x.f ->> 'path' and o.name like m.org_id || '/' || m.user_id || '/%';
  if (select count(*) from public.question_files where question_id = p_question and answer_id is not distinct from p_answer)
     <> jsonb_array_length(v_files) then
    perform private.fail('INVALID_INPUT');
  end if;
end $$;

create function public.create_question(
  p_request uuid, p_title text, p_problem text, p_context text, p_category public.knowledge_category, p_tags text[],
  p_audience public.audience, p_about_company uuid, p_about_department uuid, p_assignee uuid, p_files jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions;
begin
  if p_request is null or (p_audience = 'branch' and m.branch_id is null) or (p_audience = 'department' and m.department_id is null) then
    perform private.fail('INVALID_INPUT');
  end if;
  perform private.throttle(m.user_id, 'question', 20, '1 day');
  insert into public.questions (org_id, author_id, company_id, branch_id, department_id, audience, about_company_id, about_department_id,
                                title, problem, context, category, tags, assignee_id, request_id)
  values (m.org_id, m.user_id, m.company_id, m.branch_id, m.department_id, p_audience, p_about_company, p_about_department,
          btrim(p_title), btrim(p_problem), nullif(btrim(p_context), ''), p_category, private.clean_tags(p_tags), p_assignee, p_request)
  on conflict (author_id, request_id) do nothing returning * into q;
  if q.id is null then
    return (select id from public.questions where author_id = m.user_id and request_id = p_request);
  end if;
  perform private.check_assignee(q);
  perform private.attach_files(m, q.id, null, p_files);
  perform private.log_step(m, 'question', q.id, null, 'open');
  return q.id;
end $$;

create function public.edit_question(
  p_id uuid, p_title text, p_problem text, p_context text, p_category public.knowledge_category, p_tags text[],
  p_audience public.audience, p_about_company uuid, p_about_department uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions := private.lock_question(m, p_id, false); n public.questions;
begin
  if q.author_id <> m.user_id then perform private.fail('FORBIDDEN'); end if;
  if q.stage in ('solved', 'archived') then perform private.fail('INVALID_STATE'); end if;
  if (p_audience = 'branch' and q.branch_id is null) or (p_audience = 'department' and q.department_id is null) then
    perform private.fail('INVALID_INPUT');
  end if;
  -- Quem respondeu escreveu para aquele público.
  if p_audience <> q.audience and exists (select 1 from public.answers where question_id = q.id and author_id <> m.user_id) then
    perform private.fail('QUESTION_AUDIENCE');
  end if;
  update public.questions set title = btrim(p_title), problem = btrim(p_problem), context = nullif(btrim(p_context), ''), category = p_category,
    tags = private.clean_tags(p_tags), audience = p_audience, about_company_id = p_about_company, about_department_id = p_about_department
  where id = q.id returning * into n;
  perform private.check_assignee(n);
  if (n.title, n.problem, n.context) is distinct from (q.title, q.problem, q.context) then
    insert into public.question_revisions (org_id, question_id, content)
    values (q.org_id, q.id, jsonb_build_object('title', q.title, 'problem', q.problem, 'context', q.context));
    update public.questions set edited_at = now() where id = q.id;
  end if;
end $$;

-- Com respostas de colegas, a dúvida é arquivada em vez de excluída.
create function public.delete_question(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions := private.lock_question(m, p_id, false);
begin
  if q.author_id <> m.user_id then perform private.fail('FORBIDDEN'); end if;
  if exists (select 1 from public.answers where question_id = q.id and author_id <> m.user_id and status = 'published')
     or exists (select 1 from public.knowledge_articles where question_id = q.id) then
    perform private.fail('QUESTION_ANSWERED');
  end if;
  update public.questions set status = 'deleted' where id = q.id;
end $$;

create function public.assign_question(p_id uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions := private.lock_question(m, p_id, true);
begin
  q.assignee_id := p_user;
  perform private.check_assignee(q);
  update public.questions set assignee_id = p_user where id = q.id;
end $$;

create function private.move_question(m private.member, q public.questions, p_to public.question_stage, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.questions set stage = p_to where id = q.id;
  perform private.log_step(m, 'question', q.id, q.stage::text, p_to::text, p_note);
end $$;

-- Resolver e reabrir têm funções próprias. Aqui entram análise, volta à discussão e arquivamento.
create function public.set_question_stage(p_id uuid, p_stage public.question_stage, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions := private.lock_question(m, p_id, true);
begin
  if not (case p_stage
    when 'in_review' then q.stage in ('open', 'discussing')
    when 'discussing' then q.stage = 'in_review'
    when 'archived' then q.stage <> 'archived'
    else false end) then
    perform private.fail('INVALID_STATE');
  end if;
  perform private.move_question(m, q, p_stage, p_note);
end $$;

-- Respostas ------------------------------------------------------------------

create function public.add_answer(
  p_request uuid, p_question uuid, p_parent uuid, p_kind public.answer_kind, p_body text, p_files jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions := private.lock_question(m, p_question, false); v_parent public.answers; v_id uuid;
begin
  if p_request is null then perform private.fail('INVALID_INPUT'); end if;
  select id into v_id from public.answers where author_id = m.user_id and request_id = p_request;
  if v_id is not null then return v_id; end if;
  if q.stage = 'archived' then perform private.fail('INVALID_STATE'); end if;
  if p_parent is not null then
    select * into v_parent from public.answers where id = p_parent and question_id = q.id;
    if v_parent.id is null or not private.can_see_answer(m, v_parent) then perform private.fail('NOT_FOUND'); end if;
  end if;
  perform private.throttle(m.user_id, 'answer', 60, '10 minutes');
  insert into public.answers (org_id, question_id, parent_id, author_id, kind, body, request_id)
  values (m.org_id, q.id, coalesce(v_parent.parent_id, v_parent.id), m.user_id, coalesce(p_kind, 'solution'), btrim(p_body), p_request)
  returning id into v_id;
  perform private.attach_files(m, q.id, v_id, p_files);
  if q.stage = 'open' and q.author_id <> m.user_id then perform private.move_question(m, q, 'discussing'); end if;
  return v_id;
end $$;

-- A solução validada não muda por aqui, nem pelas mãos de quem a escreveu: é preciso reabrir a dúvida.
create function private.own_answer(m private.member, p_id uuid) returns public.answers
language plpgsql security definer set search_path = '' as $$
declare a public.answers; q public.questions;
begin
  select * into a from public.answers where id = p_id and author_id = m.user_id;
  if a.id is null then perform private.fail('NOT_FOUND'); end if;
  q := private.lock_question(m, a.question_id, false);
  select * into a from public.answers where id = p_id for update;
  if a.status <> 'published' then perform private.fail('NOT_FOUND'); end if;
  if a.id = q.accepted_answer_id then perform private.fail('ANSWER_LOCKED'); end if;
  return a;
end $$;

create function public.edit_answer(p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); a public.answers := private.own_answer(m, p_id);
begin
  if btrim(p_body) = a.body then return; end if;
  insert into public.question_revisions (org_id, question_id, answer_id, content)
  values (a.org_id, a.question_id, a.id, jsonb_build_object('body', a.body));
  update public.answers set body = btrim(p_body), edited_at = now() where id = a.id;
end $$;

create function public.delete_answer(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); a public.answers := private.own_answer(m, p_id);
begin
  update public.answers set status = 'deleted' where id = a.id;
end $$;

create function public.support_answer(p_id uuid, p_support boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); a public.answers;
begin
  if not p_support then
    delete from public.answer_supports where answer_id = p_id and user_id = m.user_id;
    return;
  end if;
  select * into a from public.answers where id = p_id;
  if a.id is null or not private.can_open_answer_id(p_id) then perform private.fail('NOT_FOUND'); end if;
  if a.author_id = m.user_id then perform private.fail('INVALID_INPUT'); end if;
  perform private.throttle(m.user_id, 'react', 120, '10 minutes');
  insert into public.answer_supports (org_id, answer_id, user_id) values (m.org_id, p_id, m.user_id) on conflict do nothing;
end $$;

-- Base de conhecimento -------------------------------------------------------

create function private.add_version(m private.member, a public.knowledge_articles, p_note text) returns void
language sql security definer set search_path = '' as $$
  insert into public.article_versions (org_id, article_id, version, title, problem, solution, note, editor_id)
  values (a.org_id, a.id, a.version, a.title, a.problem, a.solution, nullif(btrim(p_note), ''), m.user_id)
$$;

-- Leva a solução aceita para a base. Se a dúvida já tem artigo, ele ganha uma nova versão.
-- Nulo quando a moderação retirou um artigo feito desta mesma resposta: ele não volta por aqui.
create function private.put_article(m private.member, p_question uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare q public.questions; s public.answers; a public.knowledge_articles; v_old public.article_state; v_problem text;
begin
  select * into q from public.questions where id = p_question;
  select * into s from public.answers where id = q.accepted_answer_id;
  select * into a from public.knowledge_articles where question_id = q.id for update;
  if a.state = 'removed' and a.answer_id = s.id then return null; end if;
  v_problem := concat_ws(E'\n\n', q.problem, q.context);
  if a.id is null then
    insert into public.knowledge_articles (org_id, question_id, answer_id, company_id, branch_id, department_id, about_company_id,
      about_department_id, author_id, title, problem, solution, category, tags, next_review_on)
    values (q.org_id, q.id, s.id, q.company_id, q.branch_id, q.department_id, q.about_company_id, q.about_department_id, s.author_id,
      q.title, v_problem, s.body, q.category, q.tags, current_date + 365)
    returning * into a;
    perform private.add_version(m, a, null);
    perform private.log_step(m, 'article', a.id, null, 'current');
    perform private.audit(a.org_id, 'article.published', 'article', a.id, null, a.company_id);
  else
    v_old := a.state;
    update public.knowledge_articles set answer_id = s.id, author_id = s.author_id, title = q.title, problem = v_problem, solution = s.body,
      category = q.category, tags = q.tags, about_company_id = q.about_company_id, about_department_id = q.about_department_id,
      version = version + 1, state = 'current', reviewed_at = now(), next_review_on = current_date + 365
    where id = a.id returning * into a;
    perform private.add_version(m, a, 'Nova solução aceita na dúvida de origem');
    perform private.log_step(m, 'article', a.id, v_old::text, 'current');
  end if;
  return a.id;
end $$;

create function public.accept_answer(p_question uuid, p_answer uuid, p_publish boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions := private.lock_question(m, p_question, true); a public.answers;
begin
  if q.stage in ('solved', 'archived') then perform private.fail('INVALID_STATE'); end if;
  select * into a from public.answers where id = p_answer and question_id = q.id and parent_id is null for update;
  if a.id is null or not private.can_see_answer(m, a) then perform private.fail('NOT_FOUND'); end if;
  update public.questions set stage = 'solved', accepted_answer_id = a.id where id = q.id;
  perform private.log_step(m, 'question', q.id, q.stage::text, 'solved');
  if coalesce(p_publish, false) then return private.put_article(m, q.id); end if;
  return null;
end $$;

create function public.publish_article(p_question uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions := private.lock_question(m, p_question, true); v_id uuid;
begin
  if q.accepted_answer_id is null
     or exists (select 1 from public.knowledge_articles where question_id = q.id and answer_id = q.accepted_answer_id and state not in ('review', 'removed')) then
    perform private.fail('INVALID_STATE');
  end if;
  v_id := private.put_article(m, q.id);
  if v_id is null then perform private.fail('ARTICLE_REMOVED'); end if;
  return v_id;
end $$;

create function public.reopen_question(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); q public.questions := private.lock_question(m, p_id, true);
  v_reason text := private.reason(p_reason); v_to public.question_stage; a public.knowledge_articles;
begin
  if q.stage not in ('solved', 'archived') then perform private.fail('INVALID_STATE'); end if;
  v_to := case when exists (select 1 from public.answers where question_id = q.id and status = 'published') then 'discussing' else 'open' end;
  update public.questions set stage = v_to, accepted_answer_id = null where id = q.id;
  perform private.log_step(m, 'question', q.id, q.stage::text, v_to::text, v_reason);
  select * into a from public.knowledge_articles where question_id = q.id and state in ('current', 'outdated') for update;
  if a.id is not null then
    update public.knowledge_articles set state = 'review' where id = a.id;
    perform private.log_step(m, 'article', a.id, a.state::text, 'review', 'A dúvida de origem foi reaberta');
  end if;
end $$;

-- Artigo novo, sem dúvida de origem, ou nova versão de um existente. p_version evita que uma edição apague a de outra pessoa.
create function public.save_article(
  p_id uuid, p_version int, p_title text, p_problem text, p_solution text, p_category public.knowledge_category, p_tags text[],
  p_audience public.audience, p_about_company uuid, p_about_department uuid, p_next_review date, p_note text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); a public.knowledge_articles; v_old public.article_state; v_state public.article_state := 'current';
begin
  if p_next_review is not null and p_next_review <= current_date then perform private.fail('REVIEW_PAST'); end if;
  if p_id is null then
    if not private.has_permission('knowledge.curate', m.company_id) then perform private.fail('FORBIDDEN'); end if;
    if p_audience is null or (p_audience = 'branch' and m.branch_id is null) or (p_audience = 'department' and m.department_id is null) then
      perform private.fail('INVALID_INPUT');
    end if;
    perform private.throttle(m.user_id, 'article', 60, '1 day');
    insert into public.knowledge_articles (org_id, audience, company_id, branch_id, department_id, about_company_id, about_department_id,
      author_id, title, problem, solution, category, tags, next_review_on)
    values (m.org_id, p_audience, m.company_id, m.branch_id, m.department_id, p_about_company, p_about_department, m.user_id,
      btrim(p_title), btrim(p_problem), btrim(p_solution), p_category, private.clean_tags(p_tags), p_next_review)
    returning * into a;
    perform private.add_version(m, a, p_note);
    perform private.log_step(m, 'article', a.id, null, 'current');
    perform private.audit(a.org_id, 'article.published', 'article', a.id, null, a.company_id);
    return a.id;
  end if;
  a := private.lock_article(m, p_id);
  if a.state = 'archived' or a.version is distinct from p_version then perform private.fail('INVALID_STATE'); end if;
  v_old := a.state;
  if private.source_reopened(a) then v_state := 'review'; end if;
  update public.knowledge_articles set title = btrim(p_title), problem = btrim(p_problem), solution = btrim(p_solution), category = p_category,
    tags = private.clean_tags(p_tags), about_company_id = p_about_company, about_department_id = p_about_department,
    next_review_on = p_next_review, reviewed_at = now(), version = version + 1, state = v_state
  where id = a.id returning * into a;
  perform private.add_version(m, a, p_note);
  if v_old <> v_state then perform private.log_step(m, 'article', a.id, v_old::text, v_state::text, p_note); end if;
  perform private.audit(a.org_id, 'article.updated', 'article', a.id, null, a.company_id, jsonb_build_object('version', a.version));
  return a.id;
end $$;

-- Segue a mesma ordem de travas da dúvida: primeiro a origem, depois o artigo.
create function private.lock_article(m private.member, p_id uuid) returns public.knowledge_articles
language plpgsql security definer set search_path = '' as $$
declare a public.knowledge_articles;
begin
  perform 1 from public.questions where id = (select question_id from public.knowledge_articles where id = p_id) for update;
  select * into a from public.knowledge_articles where id = p_id for update;
  if a.id is null or not private.can_open_article(m, a) then perform private.fail('NOT_FOUND'); end if;
  if not private.can_curate_article(m, a) then perform private.fail('FORBIDDEN'); end if;
  return a;
end $$;
create function private.source_reopened(a public.knowledge_articles) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.questions where id = a.question_id and accepted_answer_id is null)
$$;

-- current confirma que o conteúdo foi conferido e continua valendo.
create function public.set_article_state(p_id uuid, p_state public.article_state, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); a public.knowledge_articles := private.lock_article(m, p_id); v_note text;
begin
  if p_state not in ('current', 'outdated', 'archived') or (p_state = a.state and p_state <> 'current') then perform private.fail('INVALID_STATE'); end if;
  if p_state = 'current' and private.source_reopened(a) then perform private.fail('SOURCE_OPEN'); end if;
  v_note := case when p_state = 'current' then p_note else private.reason(p_note) end;
  update public.knowledge_articles set state = p_state,
    reviewed_at = case when p_state = 'current' then now() else reviewed_at end,
    next_review_on = case when p_state = 'current' then current_date + 365 else next_review_on end
  where id = a.id;
  perform private.log_step(m, 'article', a.id, a.state::text, p_state::text, v_note);
  perform private.audit(a.org_id, 'article.' || p_state::text, 'article', a.id, null, a.company_id, jsonb_build_object('reason', v_note));
end $$;

-- A moderação retirou a solução aceita: a dúvida volta à discussão e o artigo feito dela sai do ar junto.
create function private.answer_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.workflow_history (org_id, target_type, target_id, from_state, to_state, note)
  select org_id, 'question', id, stage::text, 'discussing', 'A solução aceita foi retirada pela moderação'
  from public.questions where accepted_answer_id = new.id;
  update public.questions set stage = 'discussing', accepted_answer_id = null where accepted_answer_id = new.id;
  update public.knowledge_articles set state = 'removed' where answer_id = new.id;
  return null;
end $$;
create trigger answers_removed after update of status on public.answers
  for each row when (old.status <> 'removed' and new.status = 'removed') execute function private.answer_removed();

-- Leitura --------------------------------------------------------------------

-- Nulo quando a pessoa saiu ou há bloqueio: a tela mostra só "Colega".
create function private.credit(m private.member, p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p_user is not null and not private.is_blocked(m.user_id, p_user) then private.person_json(p_user) end
$$;
create function private.area_json(p_company uuid, p_department uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('company_id', c.id, 'company', c.name, 'department_id', d.id, 'department', d.name)
  from public.companies c left join public.departments d on d.id = p_department where c.id = p_company
$$;
create function private.files_json(p_question uuid, p_answer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'mime', mime, 'size', size, 'width', width, 'height', height, 'alt', alt)
    order by position), '[]')
  from public.question_files where question_id = p_question and answer_id is not distinct from p_answer
$$;
create function private.history_json(m private.member, p_type text, p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('from', h.from_state, 'to', h.to_state, 'note', h.note, 'at', h.created_at,
    'actor', private.credit(m, h.actor_id)) order by h.id desc), '[]')
  from public.workflow_history h where h.target_type = p_type and h.target_id = p_id
$$;

create function private.question_json(m private.member, q public.questions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'title', q.title, 'excerpt', left(q.problem, 220), 'category', q.category, 'tags', to_jsonb(q.tags),
    'stage', q.stage, 'audience', q.audience, 'created_at', q.created_at, 'author', private.credit(m, q.author_id), 'mine', q.author_id = m.user_id,
    'area', private.area_json(q.about_company_id, q.about_department_id),
    'answers', (select count(*) from public.answers a where a.question_id = q.id and a.parent_id is null and private.can_see_answer(m, a)))
$$;

create function private.answer_json(m private.member, a public.answers, q public.questions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'parent_id', a.parent_id, 'kind', a.kind, 'body', a.body, 'created_at', a.created_at,
    'edited', a.edited_at is not null, 'author', private.credit(m, a.author_id), 'mine', a.author_id = m.user_id,
    'accepted', a.id = q.accepted_answer_id is true,
    'supports', (select count(*) from public.answer_supports where answer_id = a.id),
    'supported', exists (select 1 from public.answer_supports where answer_id = a.id and user_id = m.user_id),
    'files', private.files_json(a.question_id, a.id))
$$;

create function public.get_question(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.question_json(row(m.*)::private.member, q) || jsonb_build_object(
    'problem', q.problem, 'context', q.context, 'edited', q.edited_at is not null, 'assignee', private.credit(row(m.*)::private.member, q.assignee_id),
    'files', private.files_json(q.id, null), 'can_handle', private.can_handle_question(row(m.*)::private.member, q),
    'audience_locked', exists (select 1 from public.answers a where a.question_id = q.id and a.author_id <> q.author_id),
    'can_delete', q.author_id = m.user_id and not exists (select 1 from public.knowledge_articles k where k.question_id = q.id)
      and not exists (select 1 from public.answers a where a.question_id = q.id and a.author_id <> m.user_id and a.status = 'published'),
    'history', private.history_json(row(m.*)::private.member, 'question', q.id),
    'article', (select jsonb_build_object('id', k.id, 'state', k.state, 'fresh', k.answer_id = q.accepted_answer_id is true and k.state <> 'review') from public.knowledge_articles k
                where k.question_id = q.id and private.can_open_article(row(m.*)::private.member, k)),
    'replies', (select coalesce(jsonb_agg(private.answer_json(row(m.*)::private.member, a, q)
        order by a.id = q.accepted_answer_id is true desc,
          case when a.parent_id is null then (select count(*) from public.answer_supports s where s.answer_id = a.id) else 0 end desc, a.created_at, a.id), '[]')
      from public.answers a where a.question_id = q.id and private.can_see_answer(row(m.*)::private.member, a)))
  from private.current_member() m
  join public.questions q on q.id = p_id and private.can_open_question(row(m.*)::private.member, q)
$$;

create function public.list_questions(
  p_query text default null, p_view text default 'open', p_category public.knowledge_category default null, p_tag text default null,
  p_offset int default 0, p_limit int default 20
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_words text[] := private.search_lexemes(p_query); v_any tsquery := private.search_any(v_words);
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50); v jsonb;
begin
  select coalesce(jsonb_agg(private.question_json(m, x.q) order by x.pos), '[]') into v from (
    select q, row_number() over (order by case when cardinality(v_words) > 0 then ts_rank(q.search, v_any) end desc, q.created_at desc, q.id) as pos
    from public.questions q
    where q.org_id = m.org_id and q.status = 'published'
      and case p_view
        when 'open' then q.stage in ('open', 'discussing', 'in_review')
        when 'solved' then q.stage = 'solved'
        when 'mine' then q.author_id = m.user_id
        when 'assigned' then q.assignee_id = m.user_id and q.stage in ('open', 'discussing', 'in_review')
        else true end
      and (p_category is null or q.category = p_category)
      and (nullif(btrim(p_tag), '') is null or exists (select 1 from unnest(q.tags) t where private.norm(t) = private.norm(p_tag)))
      and (cardinality(v_words) = 0 or (q.search @@ v_any and private.search_hit(q.search, v_words)))
      and private.can_open_question(m, q)
    order by pos offset greatest(coalesce(p_offset, 0), 0) limit v_limit + 1) x;
  return jsonb_build_object('items', case when jsonb_array_length(v) > v_limit then v - v_limit else v end, 'more', jsonb_array_length(v) > v_limit);
end $$;

create function private.article_json(m private.member, a public.knowledge_articles) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'title', a.title, 'excerpt', left(a.solution, 220), 'category', a.category, 'tags', to_jsonb(a.tags),
    'state', a.state, 'overdue', coalesce(a.next_review_on < current_date, false), 'version', a.version, 'author', private.credit(m, a.author_id),
    'area', private.area_json(coalesce(a.about_company_id, a.company_id), case when a.about_company_id is null then a.department_id else a.about_department_id end),
    'reviewed_at', a.reviewed_at, 'next_review_on', a.next_review_on, 'created_at', a.created_at, 'updated_at', a.updated_at,
    'audience', coalesce(a.audience, (select audience from public.questions where id = a.question_id)))
$$;

create function public.get_article(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.article_json(row(m.*)::private.member, a) || jsonb_build_object(
    'problem', a.problem, 'solution', a.solution, 'can_curate', private.can_curate_article(row(m.*)::private.member, a),
    'about', private.area_json(a.about_company_id, a.about_department_id),
    'question', (select jsonb_build_object('id', q.id, 'title', q.title, 'stage', q.stage) from public.questions q
                 where q.id = a.question_id and private.can_open_question(row(m.*)::private.member, q)),
    'sourced', a.question_id is not null, 'source_open', private.source_reopened(a),
    'files', case when a.question_id is null then '[]' else private.files_json(a.question_id, null) || private.files_json(a.question_id, a.answer_id) end,
    'people', (select coalesce(jsonb_agg(c.j), '[]') from (
      select private.credit(row(m.*)::private.member, x.id) as j from (
        select q.author_id as id from public.questions q where q.id = a.question_id
        union select r.author_id from public.answers r where r.parent_id = a.answer_id and r.status = 'published'
        union select v.editor_id from public.article_versions v where v.article_id = a.id) x
      where x.id <> a.author_id) c where c.j is not null),
    'versions', (select jsonb_agg(jsonb_build_object('version', v.version, 'note', v.note, 'at', v.created_at,
      'editor', private.credit(row(m.*)::private.member, v.editor_id)) order by v.version desc) from public.article_versions v where v.article_id = a.id),
    'history', private.history_json(row(m.*)::private.member, 'article', a.id))
  from private.current_member() m
  join public.knowledge_articles a on a.id = p_id and private.can_open_article(row(m.*)::private.member, a)
$$;

-- p_review mostra só o que pede atenção de quem cuida da base.
create function public.search_articles(
  p_query text default null, p_category public.knowledge_category default null, p_company uuid default null, p_department uuid default null,
  p_author text default null, p_skill text default null, p_from date default null, p_to date default null, p_review boolean default false,
  p_offset int default 0, p_limit int default 20
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_words text[] := private.search_lexemes(p_query); v_any tsquery := private.search_any(v_words);
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50); v_author text := nullif(private.norm(p_author), ''); v_skill text := nullif(private.norm(p_skill), ''); v jsonb;
begin
  select coalesce(jsonb_agg(private.article_json(m, x.a) order by x.pos), '[]') into v from (
    select a, row_number() over (order by case when cardinality(v_words) > 0 then ts_rank(a.search, v_any) end desc, a.updated_at desc, a.id) as pos
    from public.knowledge_articles a
    where a.org_id = m.org_id and a.state not in ('removed', 'archived')
      and (not coalesce(p_review, false) or a.state <> 'current' or a.next_review_on < current_date)
      and (p_category is null or a.category = p_category)
      and (p_company is null or coalesce(a.about_company_id, a.company_id) = p_company)
      and (p_department is null or case when a.about_company_id is null then a.department_id else a.about_department_id end = p_department)
      and (p_from is null or a.updated_at >= p_from::timestamp at time zone 'America/Sao_Paulo')
      and (p_to is null or a.updated_at < (p_to + 1)::timestamp at time zone 'America/Sao_Paulo')
      and (v_author is null or exists (select 1 from private.people p where p.id = a.author_id and not private.is_blocked(m.user_id, p.id)
        and position(v_author in private.norm(p.display_name)) > 0))
      -- Habilidade: o assunto do artigo, ou o que o autor da solução declarou e deixou visível para quem busca.
      and (v_skill is null or exists (select 1 from unnest(a.tags) t where private.norm(t) = v_skill)
        or exists (select 1 from private.people p join public.user_skills us on us.user_id = p.id join public.skills s on s.id = us.skill_id and s.slug = v_skill
          where p.id = a.author_id and not private.is_blocked(m.user_id, p.id)
            and private.in_audience(m, p.id, p.professional, p.company_id, p.branch_id, p.department_id)))
      and (cardinality(v_words) = 0 or (a.search @@ v_any and private.search_hit(a.search, v_words)))
      and private.can_open_article(m, a)
    order by pos offset greatest(coalesce(p_offset, 0), 0) limit v_limit + 1) x;
  return jsonb_build_object('items', case when jsonb_array_length(v) > v_limit then v - v_limit else v end, 'more', jsonb_array_length(v) > v_limit);
end $$;

-- O que já existe sobre o assunto, mostrado enquanto a pessoa escreve a pergunta.
create function public.similar_knowledge(p_text text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_words text[] := private.search_lexemes(left(p_text, 300)); v_any tsquery := private.search_any(v_words);
begin
  if cardinality(v_words) = 0 then return '[]'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('type', x.type, 'id', x.id, 'title', x.title, 'stage', x.stage) order by x.weight desc), '[]') from (
    select 'article' as type, a.id, a.title, a.state::text as stage, ts_rank(a.search, v_any) + 1 as weight from public.knowledge_articles a
    where a.org_id = m.org_id and a.state not in ('removed', 'archived') and a.search @@ v_any and private.search_hint(a.search, v_words)
      and private.can_open_article(m, a)
    union all
    select 'question', q.id, q.title, q.stage::text, ts_rank(q.search, v_any) from public.questions q
    where q.org_id = m.org_id and q.status = 'published' and q.stage <> 'archived' and q.search @@ v_any and private.search_hint(q.search, v_words)
      and private.can_open_question(m, q)
      and not exists (select 1 from public.knowledge_articles a where a.question_id = q.id and a.state not in ('removed', 'archived'))
    order by weight desc limit 4) x);
end $$;

-- Arquivos -------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520, array['image/webp', 'application/pdf', 'text/plain', 'text/csv',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- O anexo segue a dúvida ou a resposta. Também abre por um artigo visível e para quem modera uma denúncia sobre ele.
create function private.can_open_attachment(m private.member, f public.question_files) returns boolean
language sql stable security definer set search_path = '' as $$
  select m.user_id is not null and f.org_id = m.org_id and (
    (private.can_open_question_id(f.question_id) and (f.answer_id is null or private.can_open_answer_id(f.answer_id)))
    or exists (select 1 from public.knowledge_articles a where a.question_id = f.question_id and (f.answer_id is null or f.answer_id = a.answer_id)
      and private.can_open_article(m, a))
    or exists (select 1 from public.reports r where r.company_id = any (private.permitted_companies('content.moderate'))
      and m.user_id not in (r.target_owner_id, r.reporter_id)
      and ((r.target_type = 'question' and r.target_id = f.question_id and f.answer_id is null) or (r.target_type = 'answer' and r.target_id = f.answer_id))))
$$;
create function public.get_attachment(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('path', f.path, 'name', f.name, 'mime', f.mime) from private.current_member() m
  join public.question_files f on f.id = p_id and private.can_open_attachment(row(m.*)::private.member, f)
$$;
create function private.can_read_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.current_member() m where m.user_id is not null and (
    p_name like m.org_id || '/' || m.user_id || '/%'
    or exists (select 1 from public.question_files f where f.path = p_name and private.can_open_attachment(row(m.*)::private.member, f))))
$$;
create function private.can_write_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.current_member() m where m.user_id is not null
    and p_name ~ ('^' || m.org_id || '/' || m.user_id || '/[0-9a-f-]{36}\.(webp|pdf|txt|csv|xlsx|docx|pptx)$'))
$$;
create function private.can_delete_document(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_write_document(p_name) and not exists (select 1 from public.question_files where path = p_name)
$$;
create policy flow_documents_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and private.can_read_document(name));
create policy flow_documents_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and private.can_write_document(name));
create policy flow_documents_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and private.can_delete_document(name));

-- Denúncias: as mesmas funções de antes, agora também com dúvida, resposta e artigo -------------------------

create function private.file_names(p_question uuid, p_answer uuid) returns text
language sql stable security definer set search_path = '' as $$
  select '[Anexos: ' || string_agg(name, ', ' order by position) || ']' from public.question_files
  where question_id = p_question and answer_id is not distinct from p_answer
$$;

create or replace function public.report_content(
  p_type public.report_target, p_id uuid, p_reason public.report_reason, p_details text
) returns void
language plpgsql security definer set search_path = '' as $$
declare m private.member := private.require_member(); v_owner uuid; v_text text; v_comment public.comments; v_event public.events;
  v_question public.questions; v_answer public.answers; v_article public.knowledge_articles;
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
    when 'question' then
      select * into v_question from public.questions where id = p_id;
      if v_question.id is null or not private.can_open_question(m, v_question) then perform private.fail('NOT_FOUND'); end if;
      v_owner := v_question.author_id;
      v_text := concat_ws(E'\n', v_question.title, v_question.problem, v_question.context, private.file_names(p_id, null));
    when 'answer' then
      select * into v_answer from public.answers where id = p_id;
      if v_answer.id is null or not private.can_open_answer_id(p_id) then perform private.fail('NOT_FOUND'); end if;
      v_owner := v_answer.author_id; v_text := concat_ws(E'\n', v_answer.body, private.file_names(v_answer.question_id, p_id));
    when 'article' then
      select * into v_article from public.knowledge_articles where id = p_id;
      if v_article.id is null or not private.can_open_article(m, v_article) then perform private.fail('NOT_FOUND'); end if;
      -- Responde pelo texto quem fez a versão atual.
      select editor_id into v_owner from public.article_versions where article_id = p_id and version = v_article.version;
      v_text := concat_ws(E'\n', v_article.title, v_article.problem, v_article.solution);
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
        else '[]' end,
      'files', case r.target_type
        when 'question' then private.files_json(r.target_id, null)
        when 'answer' then (select private.files_json(a.question_id, a.id) from public.answers a where a.id = r.target_id)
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
      when 'question' then update public.questions set status = 'removed' where id = v.target_id;
      when 'answer' then update public.answers set status = 'removed' where id = v.target_id;
      when 'article' then update public.knowledge_articles set state = 'removed' where id = v.target_id;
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

-- RLS ------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['questions', 'answers', 'answer_supports', 'question_revisions', 'question_files', 'knowledge_articles',
    'article_versions', 'workflow_history'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

create policy questions_read on public.questions for select to authenticated
  using (org_id = (select private.current_org()) and private.can_open_question_id(id));
create policy answers_read on public.answers for select to authenticated
  using (org_id = (select private.current_org()) and private.can_open_answer_id(id));
create policy answer_supports_own on public.answer_supports for select to authenticated
  using (org_id = (select private.current_org()) and user_id = (select auth.uid()));
create policy knowledge_articles_read on public.knowledge_articles for select to authenticated
  using (org_id = (select private.current_org()) and private.can_open_article_id(id));
create policy question_files_read on public.question_files for select to authenticated
  using (org_id = (select private.current_org()) and private.can_read_document(path));
-- Textos anteriores e histórico só chegam pelas funções de leitura, que mostram o necessário.
create policy question_revisions_none on public.question_revisions for select to authenticated using (false);
create policy article_versions_none on public.article_versions for select to authenticated using (false);
create policy workflow_history_none on public.workflow_history for select to authenticated using (false);

revoke execute on all functions in schema private from public, anon;
revoke execute on all functions in schema public from public, anon;
grant execute on function private.before_user_created(jsonb) to supabase_auth_admin;
grant execute on function
  private.can_open_question_id(uuid), private.can_open_answer_id(uuid), private.can_open_article_id(uuid),
  private.can_read_document(text), private.can_write_document(text), private.can_delete_document(text)
to authenticated;
grant execute on function
  public.create_question(uuid, text, text, text, public.knowledge_category, text[], public.audience, uuid, uuid, uuid, jsonb),
  public.edit_question(uuid, text, text, text, public.knowledge_category, text[], public.audience, uuid, uuid),
  public.delete_question(uuid), public.assign_question(uuid, uuid), public.set_question_stage(uuid, public.question_stage, text),
  public.add_answer(uuid, uuid, uuid, public.answer_kind, text, jsonb), public.edit_answer(uuid, text), public.delete_answer(uuid),
  public.support_answer(uuid, boolean), public.accept_answer(uuid, uuid, boolean), public.publish_article(uuid),
  public.reopen_question(uuid, text), public.set_article_state(uuid, public.article_state, text),
  public.save_article(uuid, int, text, text, text, public.knowledge_category, text[], public.audience, uuid, uuid, date, text),
  public.get_question(uuid), public.list_questions(text, text, public.knowledge_category, text, int, int), public.get_article(uuid),
  public.search_articles(text, public.knowledge_category, uuid, uuid, text, text, date, date, boolean, int, int),
  public.similar_knowledge(text), public.get_attachment(uuid)
to authenticated;
