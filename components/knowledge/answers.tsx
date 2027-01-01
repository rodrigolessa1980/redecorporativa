"use client";

import { LoaderCircle, Reply, ThumbsUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { addAnswer, supportAnswer } from "@/app/(social)/duvidas/actions";
import { Chip } from "@/components/feed/composer";
import { buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/form";
import { FileField, useFiles } from "./fields";

export function AnswerForm({ question, parent, onDone }: { question: string; parent?: { id: string; name: string }; onDone?: () => void }) {
  const id = useId(), router = useRouter(), request = useRef("");
  const attach = useFiles();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form aria-label={parent ? `Complementar ${parent.name}` : "Sua resposta"} aria-busy={pending} className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      if (attach.tooBig) return setError("Os anexos juntos passam de 4,5 MB. Retire um e tente de novo.");
      request.current ||= crypto.randomUUID();
      const data = new FormData(e.currentTarget);
      data.set("request", request.current); data.set("question", question);
      if (parent) data.set("parent", parent.id);
      attach.append(data);
      setError(undefined);
      start(async () => {
        const r = await addAnswer(data).catch(() => ({ error: "Sem conexão com o servidor. Seu texto continua aqui: tente de novo." }) as const);
        if (r.error !== undefined) return setError(r.error);
        request.current = ""; setBody(""); attach.setFiles([]); router.refresh(); onDone?.();
      });
    }}>
      <label htmlFor={id} className={parent ? "sr-only" : "font-display text-xl font-bold"}>{parent ? `Complemento à resposta de ${parent.name}` : "Você sabe como resolver?"}</label>
      <textarea id={id} name="body" required minLength={2} maxLength={8000} rows={parent ? 2 : 4} autoFocus={Boolean(parent)} value={body} onChange={(e) => { setBody(e.target.value); request.current = ""; }}
        placeholder={parent ? "Acrescente um detalhe ou uma variação" : "Explique o passo a passo ou conte como foi com você"} className={`field grow ${parent ? "min-h-20" : "min-h-32"}`} />
      {!parent && <FileField {...attach} />}
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap items-center gap-2">
        {!parent && <Chip label="Tipo de resposta" name="kind" options={[{ value: "solution", label: "Sugestão de solução" }, { value: "experience", label: "Experiência parecida" }]} />}
        <button type="submit" disabled={pending || attach.reading} className={buttonClass("primary", parent ? "sm" : "md")}>{pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}{parent ? "Complementar" : "Responder"}</button>
        {parent && <button type="button" onClick={onDone} className={buttonClass("quiet", "sm")}>Cancelar</button>}
      </div>
    </form>
  );
}

export function ReplyToggle({ question, parent, name }: { question: string; parent: string; name: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <div className="basis-full"><AnswerForm question={question} parent={{ id: parent, name }} onDone={() => setOpen(false)} /></div>;
  return <button type="button" onClick={() => setOpen(true)} className={buttonClass("quiet", "sm")}><Reply className="size-4" aria-hidden="true" />Complementar</button>;
}

export function SupportButton({ id, name, mine, supported, count }: { id: string; name: string; mine: boolean; supported: boolean; count: number }) {
  const [state, setState] = useState({ supported, count });
  const [error, setError] = useState<string>();
  if (mine) return count > 0 ? <span className="px-2 text-sm font-semibold text-soft">Ajudou {count} {count === 1 ? "pessoa" : "pessoas"}</span> : null;
  async function flip() {
    const before = state, next = !state.supported;
    setState({ supported: next, count: state.count + (next ? 1 : -1) });
    const r = await supportAnswer(id, next).catch(() => ({ error: "Sem conexão. Tente de novo." }));
    setError(r.error);
    if (r.error) setState(before);
  }
  return (
    <span className="grid gap-1">
      <button type="button" aria-pressed={state.supported} aria-label={`Me ajudou: resposta de ${name}`} onClick={flip} className={`${buttonClass("quiet", "sm")} ${state.supported ? "!border-transparent !bg-tint !text-accent" : ""}`}>
        <ThumbsUp className={`size-4 ${state.supported ? "fill-current" : ""}`} aria-hidden="true" />Me ajudou{state.count > 0 && <span className="tabular-nums">{state.count}</span>}
      </button>
      {error && <span role="alert" className="text-sm text-danger">{error}</span>}
    </span>
  );
}
