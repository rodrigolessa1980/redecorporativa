import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { categoryColor } from "@/components/communities/cover";
import { buttonClass } from "@/components/ui/button";
import { Empty } from "@/components/ui/page";
import { addMonths, dayName, hour, isoDay, monthGrid, monthName, today } from "@/lib/social/dates";
import type { EventItem } from "@/lib/social/types";
import { EventRow } from "./row";

const WEEK = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MAX = 3;

/** Mês inteiro no computador. No celular, os dias com evento ganham pontos e a lista vem logo abaixo. */
export function Calendar({ month, day, events, category }: { month: string; day?: string; events: EventItem[]; category: string }) {
  const byDay = Map.groupBy(events, (e) => isoDay(e.starts_at, e.timezone));
  const url = (m: string, d?: string) => `?${new URLSearchParams({ ver: "calendario", mes: m, ...(d && { dia: d }), ...(category && { categoria: category }) })}`;
  const now = today(), list = day ? byDay.get(day) ?? [] : events;
  const arrow = `${buttonClass("quiet", "sm")} !min-h-11 !w-11 !px-0`;
  return (
    <div className="grid grid-cols-1 gap-6">
      <section className="card overflow-hidden" aria-labelledby="mes">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <h2 id="mes" className="text-2xl font-bold">{monthName(month)}</h2>
          <div className="flex gap-2">
            {month !== now.slice(0, 7) && <Link href={url(now.slice(0, 7))} className={`${buttonClass("quiet", "sm")} !min-h-11`}>Hoje</Link>}
            <Link href={url(addMonths(month, -1))} aria-label="Mês anterior" className={arrow}><ChevronLeft className="size-5" aria-hidden="true" /></Link>
            <Link href={url(addMonths(month, 1))} aria-label="Próximo mês" className={arrow}><ChevronRight className="size-5" aria-hidden="true" /></Link>
          </div>
        </div>
        <table className="w-full table-fixed border-collapse">
          <thead><tr>{WEEK.map((w) => <th key={w} scope="col" className="border-b border-line pb-2 text-center text-sm font-semibold text-soft md:px-3 md:text-left"><abbr title={w} className="no-underline">{w.slice(0, 3)}</abbr></th>)}</tr></thead>
          <tbody>
            {monthGrid(month).map((week) => (
              <tr key={week[0]} className="divide-x divide-line border-b border-line last:border-b-0">
                {week.map((d) => {
                  // Dias dos meses vizinhos ficam em branco: o calendário mostra um mês de cada vez.
                  if (d.slice(0, 7) !== month) return <td key={d} className="h-14 md:h-28" />;
                  const mine = byDay.get(d) ?? [], number = Number(d.slice(8));
                  const mark = `grid size-9 place-items-center rounded-full text-sm md:size-8 ${d === now ? "bg-action font-bold text-on-action" : mine.length ? "font-bold" : "text-soft"}`;
                  return (
                    <td key={d} className={`h-14 p-1 align-top md:h-28 md:p-1.5 ${d === day ? "bg-tint" : ""}`}>
                      {mine.length
                        ? <Link href={url(month, d)} scroll={false} aria-current={d === day ? "date" : undefined} aria-label={`${dayName(d)}, ${mine.length} ${mine.length === 1 ? "evento" : "eventos"}`} className="grid justify-items-center rounded-xl hover:bg-sunken md:justify-items-start">
                            <span className={mark}>{number}</span>
                            <span className="flex h-2 gap-0.5 md:hidden" aria-hidden="true">{mine.slice(0, MAX).map((e) => <span key={e.id} className="size-1.5 rounded-full bg-accent" />)}</span>
                          </Link>
                        : <span className="grid justify-items-center md:justify-items-start"><span className={mark}>{number}</span></span>}
                      <ul className="mt-1 grid gap-1 max-md:hidden">
                        {mine.slice(0, MAX).map((e) => (
                          <li key={e.id}>
                            <Link href={`/eventos/${e.id}`} title={e.title} className={`block rounded-lg px-2 py-1 text-xs leading-snug font-semibold text-white hover:brightness-110 ${e.status === "cancelled" ? "line-through" : ""}`} style={{ backgroundColor: categoryColor(e.category) }}>
                              <span className="line-clamp-2 break-words"><span className="font-normal">{hour(e.starts_at, e.timezone)}</span> {e.title}</span>
                            </Link>
                          </li>
                        ))}
                        {mine.length > MAX && <li className="px-2 text-xs text-soft">e mais {mine.length - MAX}</li>}
                      </ul>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {events.length === 0
        ? <Empty title="Nenhum evento neste mês">Veja os próximos meses ou marque um encontro.</Empty>
        : (
          <section className={`card p-5 sm:p-6 ${day ? "" : "md:hidden"}`} aria-labelledby="lista">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="lista" className="text-lg font-bold first-letter:uppercase">{day ? dayName(day) : "Eventos do mês"}</h2>
              {day && <Link href={url(month)} scroll={false} className="text-sm font-semibold text-accent hover:underline">Ver o mês todo</Link>}
            </div>
            {list.length ? <ul className="mt-3 grid grid-cols-1 gap-1">{list.map((e) => <EventRow key={e.id} e={e} />)}</ul> : <p className="mt-2 text-soft">Nada marcado neste dia.</p>}
          </section>
        )}
    </div>
  );
}
