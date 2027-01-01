"use client";

import { FileText, LoaderCircle, Paperclip, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { findColleagues } from "@/app/(social)/duvidas/actions";
import { MAX_UPLOAD, shrink } from "@/components/feed/shrink";
import { buttonClass } from "@/components/ui/button";
import { Avatar } from "@/components/ui/page";
import { fileSize } from "@/lib/knowledge/labels";
import type { Person } from "@/lib/social/types";

export type Picked = { key: string; file: File; url?: string; alt: string };
const ACCEPT = "image/*,.pdf,.xlsx,.docx,.pptx,.csv,.txt";

/** Anexos escolhidos. O texto do formulário permanece quando o servidor recusa. */
export function useFiles() {
  const [files, setFiles] = useState<Picked[]>([]);
  // Enquanto a imagem é reduzida ela ainda não está na lista, e enviar a deixaria para trás.
  const [reading, setReading] = useState(false);
  const live = useRef<Picked[]>([]);
  useEffect(() => { live.current = files; }, [files]);
  useEffect(() => () => live.current.forEach((f) => f.url && URL.revokeObjectURL(f.url)), []);
  const append = (data: FormData) => { for (const f of files) { data.append("files", f.file); data.append("alts", f.alt); } };
  const tooBig = files.reduce((n, f) => n + f.file.size, 0) > MAX_UPLOAD;
  return { files, setFiles, append, tooBig, reading, setReading };
}

export function FileField({ files, setFiles, setReading }: Pick<ReturnType<typeof useFiles>, "files" | "setFiles" | "setReading">) {
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  async function pick(list: FileList | null) {
    const chosen = [...(list ?? [])], fit = chosen.slice(0, 4 - files.length);
    setNote(chosen.length > fit.length ? "São até 4 anexos. Ficamos com os primeiros." : "");
    setReading(true);
    const ready = await Promise.all(fit.map(async (f) => {
      if (!f.type.startsWith("image/")) return { key: crypto.randomUUID(), file: f, alt: "" };
      const file = await shrink(f);
      return { key: crypto.randomUUID(), file, url: URL.createObjectURL(file), alt: "" };
    }));
    setFiles((old) => [...old, ...ready].slice(0, 4));
    setReading(false);
    if (input.current) input.current.value = "";
  }
  const drop = (f: Picked) => { if (f.url) URL.revokeObjectURL(f.url); setFiles((old) => old.filter((x) => x !== f)); };
  return (
    <div className="grid gap-3">
      {files.length > 0 && (
        <ul aria-label="Anexos escolhidos" className="grid gap-2">
          {files.map((f) => (
            <li key={f.key} className="flex items-center gap-3 rounded-2xl bg-sunken p-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {f.url ? <img src={f.url} alt="" className="size-12 rounded-xl object-cover" /> : <span className="grid size-12 place-items-center rounded-xl bg-surface text-accent"><FileText className="size-5" aria-hidden="true" /></span>}
              <span className="min-w-0 flex-1">
                {f.url
                  ? <input aria-label="Descrição da imagem, para quem não enxerga" placeholder="Descrever a imagem" maxLength={200} value={f.alt} onChange={(e) => setFiles((old) => old.map((x) => (x.key === f.key ? { ...x, alt: e.target.value } : x)))}
                      className="w-full rounded-lg bg-surface px-3 py-2 placeholder:text-soft" />
                  : <><span className="block truncate font-semibold">{f.file.name}</span><span className="text-sm text-soft">{fileSize(f.file.size)}</span></>}
              </span>
              <button type="button" aria-label={`Retirar ${f.url ? "imagem" : f.file.name}`} onClick={() => drop(f)} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface"><X className="size-4.5" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}
      <input ref={input} type="file" accept={ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => pick(e.target.files)} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" disabled={files.length >= 4} onClick={() => input.current?.click()} className={buttonClass("quiet", "sm")}><Paperclip className="size-4.5 text-accent" aria-hidden="true" />Anexar</button>
        <span className="text-sm text-soft">{note || "Imagens, PDF, Excel, Word, PowerPoint, CSV ou TXT. Até 4,5 MB no total."}</span>
      </div>
    </div>
  );
}

/** Busca e escolhe uma pessoa. O valor vai no campo "assignee". */
export function PersonField({ initial = null, hint }: { initial?: Person | null; hint?: string }) {
  const id = useId();
  const [person, setPerson] = useState(initial);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Person[]>();
  const [pending, start] = useTransition();
  useEffect(() => {
    if (query.trim().length < 2) return;
    const wait = setTimeout(() => start(async () => { const r = await findColleagues(query).catch(() => ({ data: [] as Person[] })); setFound(r.data ?? []); }), 300);
    return () => clearTimeout(wait);
  }, [query]);
  if (person) {
    return (
      <div className="grid gap-1.5">
        <span className="text-sm font-semibold">Responsável</span>
        <input type="hidden" name="assignee" value={person.id} />
        <div className="flex items-center gap-3 rounded-2xl bg-sunken p-2.5">
          <Avatar name={person.name} src={person.avatar} /><span className="min-w-0 flex-1"><span className="block font-semibold">{person.name}</span><span className="text-sm text-soft">{person.company}</span></span>
          <button type="button" aria-label={`Retirar ${person.name}`} onClick={() => { setPerson(null); setQuery(""); setFound(undefined); }} className="grid size-11 place-items-center rounded-full hover:bg-surface"><X className="size-4.5" aria-hidden="true" /></button>
        </div>
      </div>
    );
  }
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">Responsável <span className="font-normal text-soft">(opcional)</span></label>
      <div className="relative">
        <Search className="absolute top-1/2 left-4 size-4.5 -translate-y-1/2 text-soft" aria-hidden="true" />
        <input id={id} value={query} autoComplete="off" maxLength={80} placeholder="Nome, cargo ou habilidade" aria-describedby={hint ? `${id}-hint` : undefined} className="field !pl-11"
          onChange={(e) => { setQuery(e.target.value); if (e.target.value.trim().length < 2) setFound(undefined); }} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
        {pending && <LoaderCircle className="absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin text-soft" aria-hidden="true" />}
      </div>
      {found && (found.length === 0 ? <p role="status" className="text-sm text-soft">Ninguém encontrado com esse termo.</p> : (
        <ul aria-label="Pessoas encontradas" className="grid rounded-2xl border border-line p-1">
          {found.map((p) => (
            <li key={p.id}><button type="button" onClick={() => setPerson(p)} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-sunken">
              <Avatar name={p.name} src={p.avatar} className="size-9 text-xs" /><span className="min-w-0"><span className="block font-semibold">{p.name}</span><span className="text-sm text-soft">{[p.job_title, p.company].filter(Boolean).join(" · ")}</span></span>
            </button></li>
          ))}
        </ul>
      ))}
      {hint && <p id={`${id}-hint`} className="text-sm text-soft">{hint}</p>}
    </div>
  );
}
