import { Archive, BookOpen, CircleCheckBig, Eye, Lightbulb, Pencil, RotateCcw, SearchCheck, Trash2, UserRoundCog } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { acceptAnswer, assignQuestion, deleteAnswer, deleteQuestion, editAnswer, publishArticle, reopenQuestion, setStage } from "../actions";
import { AnswerForm, ReplyToggle, SupportButton } from "@/components/knowledge/answers";
import { PersonField } from "@/components/knowledge/fields";
import { History, ReportDialog } from "@/components/knowledge/parts";
import { Attachments, Byline, Prose, Tags } from "@/components/knowledge/text";
import { buttonClass } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/dialog";
import { Submit, TextArea } from "@/components/ui/form";
import { Badge } from "@/components/ui/page";
import { requireMember } from "@/lib/auth/session";
import { isOpen, STAGE, TOPICS } from "@/lib/knowledge/labels";
import type { Answer, Question } from "@/lib/knowledge/types";
import { read } from "@/lib/social/data";
import { AUDIENCE_SEEN, labelOf, since } from "@/lib/social/labels";

export const metadata: Metadata = { title: "Dúvida" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireMember();
  const q = await read<Question | null>("get_question", { p_id: (await params).id });
  if (!q) notFound();
  const open = isOpen(q.stage), main = q.replies.filter((r) => !r.parent_id), solution = main.find((r) => r.accepted);
  const id = <input type="hidden" name="id" value={q.id} />;
  const answer = (a: Answer) => <AnswerCard key={a.id} a={a} q={q} replies={q.replies.filter((r) => r.parent_id === a.id)} canAccept={q.can_handle && open} />;
  const others = main.filter((a) => a !== solution);
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="grid min-w-0 gap-6">
        <article className="card grid gap-5 p-5 sm:p-8">
          <div>
            <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-soft"><Badge tone={STAGE[q.stage].tone}>{STAGE[q.stage].label}</Badge>{labelOf(TOPICS, q.category)}<span className="inline-flex items-center gap-1.5"><Eye className="size-4" aria-hidden />{AUDIENCE_SEEN[q.audience]}</span></p>
            <h1 className="mt-3 text-3xl leading-tight font-bold break-words sm:text-4xl">{q.title}</h1>
          </div>
          <Byline person={q.author}> · {since(q.created_at)}{q.edited && " · editada"}</Byline>
          <Prose className="text-lg">{q.problem}</Prose>
          {q.context && <section className="rounded-2xl bg-sunken p-4 sm:p-5"><h2 className="text-base font-bold">O que já foi tentado</h2><Prose className="mt-1">{q.context}</Prose></section>}
          <Attachments files={q.files} />
          <Tags tags={q.tags} base="/duvidas?assunto=" />
          <div className="flex flex-wrap gap-2 empty:hidden">
            {q.mine && open && <Link href={`/duvidas/${q.id}/editar`} className={buttonClass("quiet", "sm")}><Pencil className="size-4" aria-hidden="true" />Editar</Link>}
            {q.can_delete && (
              <FormDialog tone="subtle" trigger={<><Trash2 className="size-4" aria-hidden="true" />Excluir</>} title="Excluir dúvida?" description="Ela deixa de aparecer para todos. Não dá para desfazer." action={deleteQuestion}>{id}<Submit tone="danger" className="justify-self-start">Excluir</Submit></FormDialog>
            )}
            {!q.mine && <ReportDialog type="question" id={q.id} label="Denunciar dúvida" />}
          </div>
        </article>

        {solution && <section aria-label="Solução aceita">{answer(solution)}</section>}
        {others.length > 0 && (
          <section aria-labelledby="respostas" className="grid gap-4">
            <h2 id="respostas" className="text-xl font-bold">{solution ? "Outras respostas" : others.length === 1 ? "1 resposta" : `${others.length} respostas`}</h2>
            {others.map(answer)}
          </section>
        )}
        {q.stage !== "archived" && <section className="card p-5 sm:p-8"><AnswerForm question={q.id} /></section>}
      </div>

      <div className="grid gap-5">
        {(q.can_handle || q.assignee || q.area) && (
          <section className="card grid gap-4 p-5" aria-labelledby="conduzir">
            <h2 id="conduzir" className="text-lg font-bold">Andamento</h2>
            {q.area && <div><p className="text-sm text-soft">Área relacionada</p><p className="font-semibold">{[q.area.company, q.area.department].filter(Boolean).join(" · ")}</p></div>}
            {q.assignee && <div><p className="mb-1.5 text-sm text-soft">Responsável</p><Byline person={q.assignee} small /></div>}
            {q.can_handle && (
              <div className="grid justify-items-start gap-2">
                {open && main.length > 0 && <p className="text-sm text-soft">Alguma resposta resolveu? Aceite a solução nela.</p>}
                {(q.stage === "open" || q.stage === "discussing") && <StageDialog id={q.id} stage="in_review" label="Colocar em análise" icon={<SearchCheck className="size-4" aria-hidden="true" />} text="Mostra a todos que alguém está verificando as respostas." />}
                {q.stage === "in_review" && <StageDialog id={q.id} stage="discussing" label="Voltar à discussão" icon={<RotateCcw className="size-4" aria-hidden="true" />} text="Mostra a todos que novas ideias são bem-vindas." />}
                {!open && (
                  <FormDialog trigger={<><RotateCcw className="size-4" aria-hidden="true" />Reabrir</>} title="Reabrir dúvida" action={reopenQuestion} description={`A dúvida volta à discussão${q.stage === "solved" ? " e a solução deixa de ser a oficial" : ""}.${q.article ? " O artigo na base fica marcado como em revisão." : ""}`}>
                    {id}<TextArea label="Por que reabrir" name="reason" minLength={5} maxLength={500} hint="Fica no histórico, visível para quem vê a dúvida." /><Submit className="justify-self-start">Reabrir</Submit>
                  </FormDialog>
                )}
                {open && (
                  <FormDialog trigger={<><UserRoundCog className="size-4" aria-hidden="true" />{q.assignee ? "Trocar responsável" : "Indicar responsável"}</>} title="Responsável pela dúvida" description="Pode conduzir a discussão e validar a solução. Precisa fazer parte do público da dúvida." action={assignQuestion}>
                    {id}<PersonField initial={q.assignee} /><Submit className="justify-self-start">Salvar</Submit>
                  </FormDialog>
                )}
                {q.stage !== "archived" && <StageDialog id={q.id} stage="archived" label="Arquivar" icon={<Archive className="size-4" aria-hidden="true" />} text="Deixa de receber respostas. Continua visível e pode ser reaberta." />}
              </div>
            )}
          </section>
        )}
        {(q.article || (q.can_handle && solution)) && (
          <section className="card p-5" aria-labelledby="na-base">
            <h2 id="na-base" className="flex items-center gap-2 text-lg font-bold"><BookOpen className="size-5 text-accent" aria-hidden="true" />Na base de conhecimento</h2>
            <p className="mt-1.5 mb-4 text-sm text-soft">{q.article?.fresh ? "Esta solução já está publicada para consulta." : q.article ? "O artigo ainda mostra a solução anterior." : "Esta solução ainda não foi publicada."}</p>
            <div className="flex flex-wrap gap-2">
              {q.article && <Link href={`/conhecimento/${q.article.id}`} className={buttonClass("quiet", "sm")}>Abrir artigo</Link>}
              {q.can_handle && solution && !q.article?.fresh && (
                <FormDialog tone="primary" trigger={q.article ? "Atualizar artigo" : "Publicar solução"} title={q.article ? "Atualizar artigo" : "Publicar na base"} description="O artigo fica visível só para quem já pode ver esta dúvida." action={publishArticle}>
                  <input type="hidden" name="question" value={q.id} /><Submit className="justify-self-start">{q.article ? "Atualizar" : "Publicar"}</Submit>
                </FormDialog>
              )}
            </div>
          </section>
        )}
        <section className="card p-5" aria-labelledby="historico"><h2 id="historico" className="text-lg font-bold">Histórico</h2><History steps={q.history} labels={STAGE} /></section>
      </div>
    </div>
  );
}

function StageDialog({ id, stage, label, icon, text }: { id: string; stage: string; label: string; icon: React.ReactNode; text: string }) {
  return (
    <FormDialog trigger={<>{icon}{label}</>} title={label} description={text} action={setStage}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="stage" value={stage} />
      <TextArea label="Observação" name="note" optional maxLength={500} /><Submit className="justify-self-start">Confirmar</Submit>
    </FormDialog>
  );
}

function OwnActions({ a }: { a: Answer }) {
  const id = <input type="hidden" name="id" value={a.id} />;
  return (
    <>
      <FormDialog trigger={<Pencil className="size-4" aria-hidden="true" />} label="Editar resposta" title="Editar resposta" action={editAnswer}>{id}<TextArea label="Texto" name="body" defaultValue={a.body} minLength={2} maxLength={8000} rows={6} /><Submit className="justify-self-start">Salvar</Submit></FormDialog>
      <FormDialog tone="subtle" trigger={<Trash2 className="size-4" aria-hidden="true" />} label="Excluir resposta" title="Excluir resposta?" description="Os complementos dela saem junto. Não dá para desfazer." action={deleteAnswer}>{id}<Submit tone="danger" className="justify-self-start">Excluir</Submit></FormDialog>
    </>
  );
}

function AnswerCard({ a, q, replies, canAccept }: { a: Answer; q: Question; replies: Answer[]; canAccept: boolean }) {
  const name = a.author?.name ?? "Colega";
  return (
    <article aria-label={`Resposta de ${name}`} className={`card grid gap-4 p-5 sm:p-7 ${a.accepted ? "!border-accent ring-1 ring-accent" : ""}`}>
      {a.accepted && <p className="flex items-center gap-2 font-display text-lg font-bold text-accent"><CircleCheckBig className="size-5.5" aria-hidden="true" />Solução aceita</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Byline person={a.author}> · {since(a.created_at)}{a.edited && " · editada"}</Byline>
        {a.kind === "experience" && <Badge><Lightbulb className="mr-1 size-3.5" aria-hidden="true" />Experiência</Badge>}
      </div>
      <Prose>{a.body}</Prose>
      <Attachments files={a.files} />
      {replies.length > 0 && (
        <ul aria-label={`Complementos à resposta de ${name}`} className="grid gap-4 border-l-2 border-line pl-4 sm:pl-5">
          {replies.map((r) => (
            <li key={r.id} className="grid gap-2">
              <div className="flex items-start justify-between gap-2"><Byline person={r.author} small> · {since(r.created_at)}{r.edited && " · editada"}</Byline>
                <span className="flex gap-1">{r.mine ? <OwnActions a={r} /> : <ReportDialog type="answer" id={r.id} label={`Denunciar complemento de ${r.author?.name ?? "colega"}`} />}</span></div>
              <Prose>{r.body}</Prose>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {canAccept && (
          <FormDialog tone="primary" trigger={<><CircleCheckBig className="size-4" aria-hidden="true" />Aceitar solução</>} label={`Aceitar a resposta de ${name} como solução`} title="Aceitar como solução" description="A dúvida passa a resolvida. Depois disso, a resposta só muda se a dúvida for reaberta." action={acceptAnswer}>
            <input type="hidden" name="question" value={q.id} /><input type="hidden" name="answer" value={a.id} />
            <label className="flex cursor-pointer gap-3 rounded-2xl bg-sunken p-4"><input type="checkbox" name="publish" defaultChecked className="mt-1 size-5 shrink-0" />
              <span><span className="font-semibold">{q.article ? "Atualizar o artigo na base de conhecimento" : "Publicar na base de conhecimento"}</span><span className="mt-0.5 block text-sm text-soft">Só quem já pode ver esta dúvida verá o artigo.</span></span></label>
            <Submit className="justify-self-start">Aceitar solução</Submit>
          </FormDialog>
        )}
        <SupportButton key={`${a.supports}-${a.supported}`} id={a.id} name={name} mine={a.mine} supported={a.supported} count={a.supports} />
        {q.stage !== "archived" && <ReplyToggle question={q.id} parent={a.id} name={name} />}
        {a.mine ? !a.accepted && <OwnActions a={a} /> : <ReportDialog type="answer" id={a.id} label={`Denunciar resposta de ${name}`} />}
      </div>
    </article>
  );
}
