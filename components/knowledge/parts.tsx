import { BadgeCheck, CircleCheckBig, Cpu, Eye, Factory, Flag, HardHat, Headset, Landmark, MessageCircle, Search, Shapes, Truck, UsersRound, Workflow, Wrench } from "lucide-react";
import Link from "next/link";
import { reportContent } from "@/app/(social)/actions";
import { buttonClass } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { Select, Submit, TextArea } from "@/components/ui/form";
import { Badge } from "@/components/ui/page";
import { ARTICLE, longDate, STAGE, TOPICS } from "@/lib/knowledge/labels";
import type { ArticleItem, KnowledgeCategory, QuestionItem, Step } from "@/lib/knowledge/types";
import { AUDIENCE_SEEN, labelOf, REASONS, since } from "@/lib/social/labels";
import type { ReportTarget } from "@/lib/social/types";
import { formatDate } from "@/lib/structure";

const ICONS: Record<KnowledgeCategory, typeof Cpu> = {
  systems: Cpu, processes: Workflow, production: Factory, logistics: Truck, maintenance: Wrench, safety: HardHat, quality: BadgeCheck, customers: Headset, finance: Landmark, people: UsersRound, other: Shapes,
};
export const TopicIcon = ({ topic, className }: { topic: KnowledgeCategory; className?: string }) => { const Icon = ICONS[topic]; return <Icon className={className} aria-hidden="true" />; };

export const tabClass = "inline-flex min-h-11 shrink-0 items-center rounded-full px-4 font-semibold text-soft hover:bg-sunken aria-[current=page]:bg-action aria-[current=page]:text-on-action";

export function QuestionCard({ q }: { q: QuestionItem }) {
  const solved = q.stage === "solved";
  return (
    <li className="card relative flex gap-4 p-5 transition-shadow hover:shadow-lg sm:gap-5 sm:p-6">
      <div className={`grid h-fit w-16 shrink-0 justify-items-center gap-0.5 rounded-2xl py-2.5 text-center max-sm:hidden ${solved ? "bg-tint text-accent" : "bg-sunken text-soft"}`}>
        {solved ? <CircleCheckBig className="size-5" aria-hidden="true" /> : <MessageCircle className="size-5" aria-hidden="true" />}
        <span className="font-display text-lg leading-tight font-bold">{q.answers}</span><span className="text-xs">{q.answers === 1 ? "resposta" : "respostas"}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-soft"><Badge tone={STAGE[q.stage].tone}>{STAGE[q.stage].label}</Badge>{labelOf(TOPICS, q.category)}{q.audience !== "organization" && <span className="inline-flex items-center gap-1.5"><Eye className="size-4" aria-hidden />{AUDIENCE_SEEN[q.audience]}</span>}</p>
        <h2 className="mt-2 text-xl leading-snug font-bold break-words"><Link href={`/duvidas/${q.id}`} className="after:absolute after:inset-0 after:rounded-card hover:underline">{q.title}</Link></h2>
        <p className="mt-1.5 line-clamp-2 break-words text-soft">{q.excerpt}</p>
        <p className="mt-3 text-sm text-soft"><span className="font-semibold text-ink">{q.mine ? "Você" : q.author?.name ?? "Colega"}</span> · {since(q.created_at)}<span className="sm:hidden"> · {q.answers} {q.answers === 1 ? "resposta" : "respostas"}</span></p>
      </div>
    </li>
  );
}

export function ArticleCard({ a }: { a: ArticleItem }) {
  return (
    <li className="card relative flex flex-col p-5 transition-shadow hover:shadow-lg sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-tint text-accent"><TopicIcon topic={a.category} className="size-5.5" /></span>
        <p className="min-w-0 flex-1 text-sm text-soft">{labelOf(TOPICS, a.category)}<br />{a.area.company}</p>
        {a.state !== "current" ? <Badge tone={ARTICLE[a.state].tone}>{ARTICLE[a.state].label}</Badge> : a.overdue && <Badge tone="amber">Revisão vencida</Badge>}
      </div>
      <h2 className="mt-4 text-xl leading-snug font-bold break-words"><Link href={`/conhecimento/${a.id}`} className="after:absolute after:inset-0 after:rounded-card hover:underline">{a.title}</Link></h2>
      <p className="mt-1.5 line-clamp-3 break-words text-soft">{a.excerpt}</p>
      <p className="mt-auto pt-4 text-sm text-soft">Solução de <span className="font-semibold text-ink">{a.author?.name ?? "um colega"}</span><br />Conferida em {longDate(a.reviewed_at)}</p>
    </li>
  );
}

export function SearchBox({ q, label, placeholder, children }: { q: string; label: string; placeholder: string; children?: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <label htmlFor="q" className="sr-only">{label}</label>
      <div className="relative flex-1">
        <Search className="absolute top-1/2 left-4 size-5 -translate-y-1/2 text-soft" aria-hidden="true" />
        <input id="q" name="q" type="search" defaultValue={q} maxLength={160} placeholder={placeholder} className="field !rounded-full !pl-12" />
      </div>
      {children}
      <button className={`${buttonClass()} max-sm:!px-4`}>Buscar</button>
    </div>
  );
}

export function Pager({ page, more, href }: { page: number; more: boolean; href: (page: number) => string }) {
  if (page === 1 && !more) return null;
  return (
    <nav aria-label="Páginas" className="mt-6 flex items-center justify-center gap-3">
      {page > 1 && <Link href={href(page - 1)} className={buttonClass("quiet", "sm")}>Anterior</Link>}
      <span className="text-sm text-soft">Página {page}</span>
      {more && <Link href={href(page + 1)} className={buttonClass("quiet", "sm")}>Próxima</Link>}
    </nav>
  );
}

export function History({ steps, labels }: { steps: Step[]; labels: Record<string, { label: string }> }) {
  return (
    <ol className="mt-4 grid gap-4 border-l-2 border-line pl-4">
      {steps.map((s, i) => (
        <li key={`${s.at}-${i}`} className="relative text-sm before:absolute before:top-1.5 before:-left-[1.3rem] before:size-2 before:rounded-full before:bg-accent">
          <p className="font-semibold">{labels[s.to]?.label ?? s.to}</p>
          <p className="text-soft">{s.actor?.name ?? "Sistema"}, {formatDate(s.at)}</p>
          {s.note && <p className="mt-1 break-words">{s.note}</p>}
        </li>
      ))}
    </ol>
  );
}

export function ReportDialog({ type, id, label }: { type: ReportTarget; id: string; label: string }) {
  return (
    <FormDialog trigger={<Flag className="size-4" aria-hidden="true" />} label={label} title={label} action={reportContent} description="Sua identidade fica restrita a quem faz a moderação.">
      <input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} />
      <Select label="O que aconteceu" name="reason" options={REASONS} />
      <TextArea label="Detalhes" name="details" optional maxLength={500} hint="Casos de assédio, saúde ou conflito individual pedem também o canal reservado da sua empresa." />
      <Submit className="justify-self-start">Enviar denúncia</Submit>
    </FormDialog>
  );
}
