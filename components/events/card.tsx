import { BadgeCheck, Clock, MapPin } from "lucide-react";
import Link from "next/link";
import { Cover } from "@/components/communities/cover";
import { Avatar } from "@/components/ui/page";
import { hours, longDay } from "@/lib/social/dates";
import { CATEGORIES, labelOf } from "@/lib/social/labels";
import type { EventItem } from "@/lib/social/types";
import { DateTile, goingText, MyStatus } from "./row";

export const Kicker = ({ e }: { e: EventItem }) => (
  <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-soft">
    {e.official && <span className="inline-flex items-center gap-1 font-semibold text-accent"><BadgeCheck className="size-4" aria-hidden="true" />Oficial<span aria-hidden="true">·</span></span>}
    {e.community ? e.community.name : labelOf(CATEGORIES, e.category)}
  </p>
);
const Faces = ({ e }: { e: EventItem }) => (
  <span className="flex min-w-0 items-center gap-2.5">
    {e.faces.length > 0 && <span className="flex shrink-0 -space-x-1.5">{e.faces.map((f) => <Avatar key={f.id} name={f.name} src={f.avatar} className="size-8 text-[0.7rem] ring-2 ring-surface" />)}</span>}
    <span className="text-sm text-soft">{goingText(e.going)}</span>
  </span>
);

export function EventCard({ e }: { e: EventItem }) {
  return (
    <li className={`card group relative flex flex-col overflow-hidden ${e.status === "cancelled" ? "opacity-80" : ""}`}>
      <Cover community={e} bucket="events" className="h-32" />
      <div className="flex flex-1 flex-col p-5 pt-0">
        <div className="-mt-9 flex items-end justify-between gap-3"><span className="relative"><DateTile e={e} /></span><MyStatus e={e} /></div>
        <div className="mt-3"><Kicker e={e} /></div>
        <h3 className="mt-0.5 text-xl leading-tight font-bold break-words"><Link href={`/eventos/${e.id}`} className="after:absolute after:inset-0 group-hover:underline">{e.title}</Link></h3>
        <p className="mt-2.5 flex items-start gap-2 text-sm text-soft"><Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span><span className="sr-only">{longDay(e)}, </span>{hours(e)}</span></p>
        <p className="mt-1 flex items-start gap-2 text-sm text-soft"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="line-clamp-1 break-all">{e.location}</span></p>
        <div className="mt-auto pt-5"><Faces e={e} /></div>
      </div>
    </li>
  );
}

/** O próximo evento abre a agenda em destaque. */
export function NextEvent({ e }: { e: EventItem }) {
  return (
    <article className="card group relative mb-9 grid overflow-hidden md:grid-cols-[1.25fr_1fr]">
      <Cover community={e} bucket="events" large className="h-48 md:h-full md:min-h-80" />
      <div className="flex flex-col items-start p-6 sm:p-8">
        <div className="mb-5 flex w-full items-start justify-between gap-3"><DateTile e={e} size="lg" /><MyStatus e={e} /></div>
        <Kicker e={e} />
        <h2 className="mt-1 text-3xl leading-tight font-bold break-words"><Link href={`/eventos/${e.id}`} className="after:absolute after:inset-0 group-hover:underline">{e.title}</Link></h2>
        <p className="mt-4 flex items-start gap-2.5"><Clock className="mt-1 size-4.5 shrink-0 text-accent" aria-hidden="true" /><span>{longDay(e)}<br /><span className="text-soft">{hours(e)}</span></span></p>
        <p className="mt-2 flex items-start gap-2.5"><MapPin className="mt-1 size-4.5 shrink-0 text-accent" aria-hidden="true" /><span className="break-words">{e.location}</span></p>
        <div className="mt-auto pt-6"><Faces e={e} /></div>
      </div>
    </article>
  );
}
