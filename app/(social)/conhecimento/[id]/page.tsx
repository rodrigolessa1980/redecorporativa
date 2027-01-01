import { Archive, CircleCheckBig, Eye, MessageCircleQuestionMark, Pencil, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setArticleState } from "../../duvidas/actions";
import { History, ReportDialog, TopicIcon } from "@/components/knowledge/parts";
import { Attachments, Byline, Prose, Tags } from "@/components/knowledge/text";
import { buttonClass } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { Submit, TextArea } from "@/components/ui/form";
import { Badge } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { ARTICLE, longDate, TOPICS } from "@/lib/knowledge/labels";
import type { Article } from "@/lib/knowledge/types";
import { read } from "@/lib/social/data";
import { AUDIENCE_SEEN, labelOf } from "@/lib/social/labels";

export const metadata: Metadata = { title: "Artigo" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const a = await read<Article | null>("get_article", { p_id: (await params).id });
  if (!a) notFound();
  const why = a.history.find((h) => h.to === a.state)?.note;
  const warning = a.state === "review" ? "A dúvida de origem foi reaberta. Confira com alguém da área antes de usar esta solução."
    : a.state === "outdated" ? "Esta solução foi marcada como desatualizada." : a.state === "archived" ? "Artigo arquivado. Só quem cuida da base ainda vê."
      : a.overdue ? `A revisão estava prevista para ${longDate(a.next_review_on!)}. O conteúdo pode ter mudado.` : null;
  const editor = a.versions[0]?.editor?.id;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <article className="card min-w-0 overflow-hidden">
        <header className="p-5 sm:p-9 sm:pb-7">
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-soft"><TopicIcon topic={a.category} className="size-5 text-accent" />{labelOf(TOPICS, a.category)}<span className="inline-flex items-center gap-1.5"><Eye className="size-4" aria-hidden />{AUDIENCE_SEEN[a.audience]}</span>
            {(a.state !== "current" || a.overdue) && <Badge tone={a.state === "current" ? "amber" : ARTICLE[a.state].tone}>{a.state === "current" ? "Revisão vencida" : ARTICLE[a.state].label}</Badge>}</p>
          <h1 className="mt-3 text-3xl leading-tight font-bold break-words sm:text-4xl">{a.title}</h1>
          <div className="mt-5"><Byline person={a.author}> · autor da solução</Byline></div>
        </header>
        {warning && (
          <div role="note" className="mx-5 mb-6 flex gap-3 rounded-2xl bg-amber-soft p-4 text-amber sm:mx-9">
            <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" /><div><p className="font-semibold">{warning}</p>{a.state !== "review" && a.state !== "current" && why && <p className="mt-1 text-ink">{why}</p>}</div>
          </div>
        )}
        <section className="border-t border-line p-5 sm:p-9" aria-labelledby="problema"><h2 id="problema" className="text-lg font-bold">O problema</h2><Prose className="mt-2 text-soft">{a.problem}</Prose></section>
        <section className="border-t border-line p-5 sm:p-9" aria-labelledby="solucao">
          <h2 id="solucao" className="flex items-center gap-2.5 text-2xl font-bold"><CircleCheckBig className="size-6 text-accent" aria-hidden="true" />A solução</h2>
          <Prose className="mt-3 text-lg">{a.solution}</Prose>
        </section>
        {(a.files.length > 0 || a.tags.length > 0) && <div className="grid gap-5 border-t border-line p-5 sm:p-9"><Attachments files={a.files} /><Tags tags={a.tags} base="/conhecimento?q=" /></div>}
      </article>

      <div className="grid gap-5">
        {a.can_curate && (
          <section className="card grid justify-items-start gap-2 p-5" aria-labelledby="cuidar">
            <h2 id="cuidar" className="mb-1 text-lg font-bold">Cuidar do artigo</h2>
            {a.state !== "archived" && <Link href={`/conhecimento/${a.id}/editar`} className={buttonClass("quiet", "sm")}><Pencil className="size-4" aria-hidden="true" />Editar</Link>}
            {!a.source_open && <StateDialog id={a.id} state="current" label={a.state === "archived" ? "Publicar de novo" : "Confirmar que vale"} icon={<CircleCheckBig className="size-4" aria-hidden="true" />} text="Registra que você conferiu o conteúdo hoje. A próxima revisão fica para daqui a um ano." />}
            {a.state === "current" && <StateDialog id={a.id} state="outdated" required label="Marcar como desatualizado" icon={<TriangleAlert className="size-4" aria-hidden="true" />} text="O artigo continua visível, com um aviso no topo." />}
            {a.state !== "archived" && <StateDialog id={a.id} state="archived" required label="Arquivar" icon={<Archive className="size-4" aria-hidden="true" />} text="Sai da busca e deixa de aparecer para os colegas. Nada é apagado." />}
            {a.source_open && <p className="text-sm text-soft">A dúvida de origem está aberta. Aceite uma solução nela para este artigo voltar a valer.</p>}
          </section>
        )}
        <section className="card p-5" aria-labelledby="ficha">
          <h2 id="ficha" className="text-lg font-bold">Sobre este artigo</h2>
          <dl className="mt-3 grid gap-3 text-sm [&_dd]:font-semibold [&_dt]:text-soft">
            <div><dt>Empresa</dt><dd>{a.area.company}</dd></div>
            {a.area.department && <div><dt>Departamento</dt><dd>{a.area.department}</dd></div>}
            <div><dt>Criado em</dt><dd>{longDate(a.created_at)}</dd></div>
            <div><dt>Conferido em</dt><dd>{longDate(a.reviewed_at)}</dd></div>
            {a.next_review_on && <div><dt>Próxima revisão</dt><dd>{longDate(a.next_review_on)}</dd></div>}
          </dl>
          {a.question && <Link href={`/duvidas/${a.question.id}`} className={`${buttonClass("quiet", "sm")} mt-4`}><MessageCircleQuestionMark className="size-4" aria-hidden="true" />Ver a dúvida original</Link>}
        </section>
        {a.people.length > 0 && <section className="card p-5" aria-labelledby="envolvidos"><h2 id="envolvidos" className="text-lg font-bold">Quem ajudou</h2><ul className="mt-3 grid gap-3">{a.people.map((p) => <li key={p.id}><Byline person={p} small /></li>)}</ul></section>}
        <section className="card p-5" aria-labelledby="versoes">
          <h2 id="versoes" className="text-lg font-bold">Versões</h2>
          <ol className="mt-3 grid gap-3 text-sm">{a.versions.map((v) => <li key={v.version}><p className="font-semibold">Versão {v.version}</p><p className="text-soft">{v.editor?.name ?? "Colega"}, {longDate(v.at)}</p>{v.note && <p className="mt-0.5 break-words">{v.note}</p>}</li>)}</ol>
          {a.history.length > 1 && <details className="mt-4"><summary className="inline-flex min-h-9 items-center text-sm font-semibold text-accent hover:underline">Mudanças de situação</summary><History steps={a.history} labels={ARTICLE} /></details>}
        </section>
        {editor !== me.user_id && <div><ReportDialog type="article" id={a.id} label="Denunciar artigo" /></div>}
      </div>
    </div>
  );
}

function StateDialog({ id, state, label, icon, text, required = false }: { id: string; state: string; label: string; icon: React.ReactNode; text: string; required?: boolean }) {
  return (
    <FormDialog trigger={<>{icon}{label}</>} title={label} description={text} action={setArticleState}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="state" value={state} />
      <TextArea label={required ? "Motivo" : "Observação"} name="note" optional={!required} minLength={required ? 5 : undefined} maxLength={500} /><Submit className="justify-self-start">Confirmar</Submit>
    </FormDialog>
  );
}
