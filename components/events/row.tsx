import Link from "next/link";
import { Badge } from "@/components/ui/page";
import { hour, tile } from "@/lib/social/dates";
import type { EventItem } from "@/lib/social/types";

export function DateTile({ e, size = "md" }: { e: EventItem; size?: "sm" | "md" | "lg" }) {
  const t = tile(e);
  const box = { sm: "w-12 rounded-xl py-1.5", md: "w-16 rounded-2xl py-2", lg: "w-20 rounded-3xl py-3" }[size];
  const number = { sm: "text-xl", md: "text-2xl", lg: "text-4xl" }[size];
  return (
    <span aria-hidden="true" className={`grid shrink-0 justify-items-center bg-surface text-center leading-none text-ink ${size === "sm" ? "!bg-sunken" : "shadow-card ring-1 ring-line"} ${box}`}>
      <span className={`font-semibold text-accent ${size === "lg" ? "text-sm" : "text-xs"}`}>{t.month}</span>
      <span className={`mt-0.5 font-display font-bold ${number}`}>{t.day}</span>
      {size !== "sm" && <span className="mt-1 text-xs text-soft">{t.week}</span>}
    </span>
  );
}

export const isFull = (e: EventItem) => e.capacity !== null && e.going >= e.capacity;
export const goingText = (n: number) => (n === 0 ? "Ninguém confirmou ainda" : n === 1 ? "1 pessoa vai" : `${n} pessoas vão`);

/** O que mais importa para quem vê, em uma etiqueta só. */
export function MyStatus({ e }: { e: EventItem }) {
  if (e.status === "draft") return <Badge tone="amber">Rascunho</Badge>;
  if (e.status === "cancelled") return <Badge tone="red">Cancelado</Badge>;
  const done = e.status === "done";
  if (!done && e.changed) return <Badge tone="amber">Horário ou local mudou</Badge>;
  if (e.mine === "going") return <Badge tone="good">{done ? "Você foi" : "Você vai"}</Badge>;
  if (!done && e.mine === "waitlist") return <Badge tone="amber">Na lista de espera</Badge>;
  if (!done && e.mine === "maybe") return <Badge>Talvez</Badge>;
  if (!done && isFull(e)) return <Badge>Lotado</Badge>;
  return null;
}

/** Linha curta para as colunas laterais e para o calendário. */
export function EventRow({ e }: { e: EventItem }) {
  const t = tile(e);
  return (
    <li>
      <Link href={`/eventos/${e.id}`} className="-mx-2 flex items-center gap-3 rounded-xl p-2 hover:bg-sunken">
        <DateTile e={e} size="sm" />
        <span className="min-w-0 flex-1">
          <span className={`block leading-snug font-semibold break-words ${e.status === "cancelled" ? "line-through" : ""}`}>{e.title}</span>
          <span className="block truncate text-sm text-soft"><span className="sr-only">{t.day} de {t.month}, </span><span className="capitalize">{t.week}</span>, {hour(e.starts_at, e.timezone)} · {e.location}</span>
          {(e.mine && e.mine !== "declined") || e.status !== "scheduled" ? <span className="mt-1 block"><MyStatus e={e} /></span> : null}
        </span>
      </Link>
    </li>
  );
}
