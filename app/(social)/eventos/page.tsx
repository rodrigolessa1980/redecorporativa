import { CalendarPlus, ListFilter } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Calendar } from "@/components/events/calendar";
import { EventCard, NextEvent } from "@/components/events/card";
import { buttonClass } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { read } from "@/lib/social/data";
import { addMonths, isoDay, monthName, today } from "@/lib/social/dates";
import { CATEGORIES } from "@/lib/social/labels";
import type { EventPage } from "@/lib/social/types";

export const metadata: Metadata = { title: "Eventos" };

const VIEWS = [["", "Próximos", "upcoming"], ["calendario", "Calendário", "range"], ["meus", "Meus", "mine"], ["historico", "Histórico", "past"]] as const;
const EMPTY = {
  upcoming: ["Nada marcado por enquanto", "Um café, uma pelada, um treino de planilha: marque o primeiro encontro."],
  mine: ["Você ainda não tem eventos", "Aqui aparecem os que você organiza, confirmou ou marcou como talvez."],
  past: ["Ainda não há histórico", "Os eventos que terminarem ficam guardados aqui."],
} as const;

export default async function Page({ searchParams }: { searchParams: Promise<Record<"ver" | "categoria" | "mes" | "dia" | "depois" | "id", string | undefined>> }) {
  await requireMember();
  const s = await searchParams;
  const [view, , scope] = VIEWS.find(([v]) => v === (s.ver ?? "")) ?? VIEWS[0];
  const category = CATEGORIES.some((c) => c.value === s.categoria) ? s.categoria! : "";
  const filter = { p_category: category || null };
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(s.mes ?? "") ? s.mes! : today().slice(0, 7);
  const day = s.dia?.startsWith(month) && /^\d{4}-\d\d-\d\d$/.test(s.dia) ? s.dia : undefined;
  const after = s.depois && !Number.isNaN(Date.parse(s.depois)) && s.id ? { p_after: s.depois, p_after_id: s.id } : {};
  const page = await read<EventPage | null>("list_events", scope === "range"
    ? { ...filter, p_scope: scope, p_from: `${month}-01`, p_to: new Date(Date.parse(`${addMonths(month, 1)}-01T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10), p_limit: 200 }
    : { ...filter, p_scope: scope, ...after }) ?? { events: [], next: null };
  const href = (v: string, more: Record<string, string> = {}) => {
    const q = new URLSearchParams({ ...(v && { ver: v }), ...(category && { categoria: category }), ...more }).toString();
    return q ? `/eventos?${q}` : "/eventos";
  };
  const star = scope === "upcoming" && !s.depois && page.events[0]?.status === "scheduled" ? page.events[0] : undefined;
  const months = Map.groupBy(star ? page.events.slice(1) : page.events, (e) => isoDay(e.starts_at, e.timezone).slice(0, 7));
  const tab = "inline-flex min-h-11 shrink-0 items-center rounded-full px-4 font-semibold text-soft hover:bg-sunken aria-[current=page]:bg-action aria-[current=page]:text-on-action";
  return (
    <>
      <PageHeader title="Eventos" description="Encontros para sair da tela. Participe do que quiser, quando quiser.">
        <Link href="/eventos/novo" className={buttonClass()}><CalendarPlus className="size-5" aria-hidden="true" />Criar evento</Link>
      </PageHeader>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Mostrar" className="-mx-4 flex gap-1 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
          {VIEWS.map(([v, label]) => <Link key={v} href={href(v)} aria-current={v === view ? "page" : undefined} className={tab}>{label}</Link>)}
        </nav>
        <form className="flex gap-2">
          {view && <input type="hidden" name="ver" value={view} />}
          {scope === "range" && <input type="hidden" name="mes" value={month} />}
          <select name="categoria" aria-label="Categoria" defaultValue={category} className="min-h-11 max-w-full rounded-full border border-line bg-surface px-4 text-sm font-semibold">
            <option value="">Todas as categorias</option>
            {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <button aria-label="Filtrar" className={`${buttonClass("quiet", "sm")} !min-h-11`}><ListFilter className="size-5" aria-hidden="true" /></button>
        </form>
      </div>
      {scope === "range" ? <Calendar month={month} day={day} events={page.events} category={category} />
        : page.events.length === 0 ? <Empty title={category ? "Nenhum evento nessa categoria" : EMPTY[scope][0]}>{category ? "Escolha outra categoria ou veja todas." : EMPTY[scope][1]}</Empty> : (
          <>
            {star && <NextEvent e={star} />}
            {[...months].map(([m, events]) => (
              <section key={m} className="mb-9" aria-labelledby={`mes-${m}`}>
                <h2 id={`mes-${m}`} className="mb-4 text-xl font-bold">{monthName(m)}</h2>
                <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{events.map((e) => <EventCard key={e.id} e={e} />)}</ul>
              </section>
            ))}
            {page.next && <Link href={href(view, { depois: page.next.at, id: page.next.id })} className={buttonClass("quiet")}>Ver mais eventos</Link>}
          </>
        )}
    </>
  );
}
