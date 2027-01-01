-- FLOW Connect · Fase 2 · Dúvidas e base de conhecimento: tipos. Um valor novo de enum só pode ser usado
-- depois de gravado, por isso este arquivo vem separado do restante.

alter type public.report_target add value if not exists 'question';
alter type public.report_target add value if not exists 'answer';
alter type public.report_target add value if not exists 'article';

create type public.knowledge_category as enum (
  'systems', 'processes', 'production', 'logistics', 'maintenance', 'safety', 'quality', 'customers', 'finance', 'people', 'other'
);
create type public.question_stage as enum ('open', 'discussing', 'in_review', 'solved', 'archived');
create type public.answer_kind as enum ('solution', 'experience');
-- review: a dúvida de origem foi reaberta. removed: retirado pela moderação.
create type public.article_state as enum ('current', 'review', 'outdated', 'archived', 'removed');
