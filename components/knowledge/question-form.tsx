"use client";

import { BookOpen, LoaderCircle, MessageCircleQuestionMark, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveQuestion, similar } from "@/app/(social)/duvidas/actions";
import { TagInput } from "@/components/profile/editors";
import { buttonClass } from "@/components/ui/button";
import { Field, Notice, Select, TextArea } from "@/components/ui/form";
import { TOPICS } from "@/lib/knowledge/labels";
import { looksSensitive } from "@/lib/knowledge/sensitive";
import type { Question, Similar } from "@/lib/knowledge/types";
import { FileField, PersonField, useFiles } from "./fields";

type Options = { value: string; label: string }[];
export const areaValue = (a: { company_id: string; department_id: string | null } | null) => (a ? [a.company_id, a.department_id].filter(Boolean).join("/") : "");

export function QuestionForm({ question, audiences, areas, suggestions }: { question?: Question; audiences: Options; areas: Options; suggestions: string[] }) {
  const router = useRouter();
  const request = useRef("");
  const [title, setTitle] = useState(question?.title ?? "");
  const [found, setFound] = useState<Similar[]>([]);
  const [sensitive, setSensitive] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const attach = useFiles();

  useEffect(() => {
    if (question) return;
    let alive = true;
    const wait = setTimeout(async () => {
      const r = title.trim().length < 8 ? { data: [] } : await similar(title).catch(() => ({ data: [] as Similar[] }));
      if (alive) setFound(r.data ?? []);
    }, 500);
    return () => { alive = false; clearTimeout(wait); };
  }, [title, question]);

  function check(form: HTMLFormElement) {
    const d = new FormData(form);
    setSensitive(looksSensitive(...["title", "problem", "context"].map((k) => String(d.get(k) ?? ""))));
    request.current = "";
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    if (attach.tooBig) return setError("Os anexos juntos passam de 4,5 MB. Retire um e tente de novo.");
    request.current ||= crypto.randomUUID();
    const data = new FormData(e.currentTarget);
    data.set("request", request.current);
    attach.append(data);
    setError(undefined);
    start(async () => {
      const r = await saveQuestion(data).catch(() => ({ error: "Sem conexão com o servidor. Seu texto continua aqui: tente de novo." }) as const);
      if (r.error !== undefined) return setError(r.error);
      router.push(`/duvidas/${r.data}`);
    });
  }

  return (
    <form onSubmit={submit} onChange={(e) => check(e.currentTarget)} aria-busy={pending} className="card grid gap-6 p-5 sm:p-8">
      {question && <input type="hidden" name="id" value={question.id} />}
      <div className="grid gap-3">
        <Field label="Sua pergunta" name="title" value={title} onChange={(e) => setTitle(e.target.value)} minLength={10} maxLength={160} placeholder="Como automatizar a conferência de duas planilhas?" autoComplete="off" />
        <div aria-live="polite">
          {found.length > 0 && (
            <div className="rounded-2xl bg-tint p-4">
              <p className="font-semibold">Talvez já exista uma resposta</p>
              <ul className="mt-2 grid gap-1">
                {found.map((f) => (
                  <li key={f.id}><Link target="_blank" href={`/${f.type === "article" ? "conhecimento" : "duvidas"}/${f.id}`} className="flex min-h-9 items-center gap-2.5 font-medium text-accent hover:underline">
                    {f.type === "article" ? <BookOpen className="size-4.5 shrink-0" aria-hidden="true" /> : <MessageCircleQuestionMark className="size-4.5 shrink-0" aria-hidden="true" />}{f.title}
                  </Link></li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      <TextArea label="O que acontece" name="problem" defaultValue={question?.problem} minLength={20} maxLength={5000} rows={5} hint="Descreva o processo, não as pessoas. Quanto mais claro, mais rápida a ajuda." />
      <TextArea label="O que você já tentou" name="context" optional defaultValue={question?.context ?? ""} maxLength={3000} />
      {!question && <FileField {...attach} />}
      <div className="grid gap-5 border-t border-line pt-6 sm:grid-cols-2">
        <Select label="Categoria" name="category" defaultValue={question?.category ?? ""} empty="Escolha" options={TOPICS} />
        <Select label="Área relacionada" name="area" optional defaultValue={areaValue(question?.area ?? null)} empty="Nenhuma em especial" options={areas} />
        <TagInput label="Assuntos" name="tags" initial={question?.tags ?? []} suggestions={suggestions} max={8} hint="Enter ou vírgula adiciona. Até 8." />
        {question?.audience_locked
          ? <div className="grid content-start gap-1.5"><span className="text-sm font-semibold">Quem pode ver</span><input type="hidden" name="audience" value={question.audience} /><p className="field !border-line text-soft">{audiences.find((a) => a.value === question.audience)?.label}</p><p className="text-sm text-soft">Não muda mais, porque colegas já responderam.</p></div>
          : <Select label="Quem pode ver" name="audience" defaultValue={question?.audience ?? "organization"} options={audiences} hint="Vale também para as respostas e para o artigo que sair daqui." />}
        {!question && <div className="sm:col-span-2"><PersonField hint="Quem pode conduzir a dúvida e validar a solução com você." /></div>}
      </div>
      {sensitive ? (
        <div className="grid gap-3 rounded-2xl bg-amber-soft p-4 text-amber">
          <p className="flex gap-2.5 font-semibold"><ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />Este assunto pode pedir um canal reservado</p>
          <p className="text-ink">Assédio, salários, conflitos entre pessoas, denúncias e informações confidenciais não devem ser tratados aqui. Procure o RH ou o canal reservado da sua empresa.</p>
          <label className="flex cursor-pointer gap-3 text-ink"><input type="checkbox" required className="mt-0.5 size-5 shrink-0" />Minha dúvida é sobre um processo e não expõe ninguém.</label>
        </div>
      ) : <p className="text-sm text-soft">Assédio, salários, conflitos e denúncias têm canal próprio: procure o RH ou o canal reservado da sua empresa.</p>}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending || attach.reading} className={buttonClass()}>{pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}{question ? "Salvar" : "Publicar dúvida"}</button>
        <Link href={question ? `/duvidas/${question.id}` : "/duvidas"} className={buttonClass("quiet")}>Cancelar</Link>
      </div>
    </form>
  );
}
