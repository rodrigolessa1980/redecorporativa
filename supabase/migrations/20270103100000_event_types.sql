-- FLOW Connect · Fase 2 · Eventos: tipos. Um valor novo de enum só pode ser usado depois de gravado,
-- por isso este arquivo vem separado do restante.

alter type public.report_target add value if not exists 'event';

-- "Concluído" não é gravado: é o evento agendado cujo horário já terminou. Assim nunca fica desatualizado.
create type public.event_status as enum ('draft', 'scheduled', 'cancelled', 'removed');
create type public.attendance as enum ('going', 'maybe', 'declined', 'waitlist');
