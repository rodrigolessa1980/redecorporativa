"use client";

import { Camera, LoaderCircle, Plus, Trash2, X } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { shrink } from "@/components/feed/shrink";
import { buttonClass } from "@/components/ui/button";
import { Field, Notice, Select } from "@/components/ui/form";
import { ITEMS } from "@/lib/social/labels";
import type { ProfileItem } from "@/lib/social/types";

/** Lista de palavras. Enter ou vírgula adiciona; o que ficou digitado também é enviado. */
export function TagInput({ label, name, hint, initial, suggestions, max = 30 }: {
  label: string; name: string; hint?: string; initial: string[]; suggestions: string[]; max?: number;
}) {
  const id = useId();
  const [tags, setTags] = useState(initial);
  const [text, setText] = useState("");
  const add = (value: string) => {
    const fresh = value.split(",").map((t) => t.trim().slice(0, 40)).filter((t) => t.length > 1 && !tags.some((o) => o.toLowerCase() === t.toLowerCase()));
    setTags([...tags, ...fresh].slice(0, max));
    setText("");
  };
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <div className="field flex flex-wrap items-center gap-1.5 !p-2 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-accent">
        {tags.map((t) => (
          <span key={t} className="inline-flex items-center rounded-full bg-tint pl-3 text-sm font-semibold text-accent">
            {t}<input type="hidden" name={name} value={t} />
            <button type="button" aria-label={`Retirar ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))} className="grid size-8 place-items-center rounded-full hover:bg-surface/60"><X className="size-3.5" aria-hidden="true" /></button>
          </span>
        ))}
        <input id={id} name={name} value={text} maxLength={40} list={`${id}-list`} autoComplete="off" aria-describedby={hint ? `${id}-hint` : undefined}
          className="min-h-8 min-w-32 flex-1 bg-transparent px-2 outline-none"
          onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim()) { e.preventDefault(); add(text); } }} />
        <datalist id={`${id}-list`}>{suggestions.filter((s) => !tags.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
      </div>
      {hint && <p id={`${id}-hint`} className="text-sm text-soft">{hint}</p>}
    </div>
  );
}

export function ItemsEditor({ initial }: { initial: ProfileItem[] }) {
  const counter = useRef(initial.length);
  const [rows, setRows] = useState(initial.map((item, key) => ({ key, item })));
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1.5 text-sm font-semibold">Formação, certificações, experiências e projetos <span className="font-normal text-soft">(opcional)</span></legend>
      {rows.map(({ key, item }) => (
        <div key={key} className="grid gap-3 rounded-2xl bg-sunken p-4 sm:grid-cols-[10rem_1fr]">
          <Select label="Tipo" name="item_kind" defaultValue={item.kind} options={ITEMS} />
          <Field label="Título" name="item_title" defaultValue={item.title} maxLength={120} minLength={2} />
          <Field label="Ano" name="item_year" optional defaultValue={item.year ?? ""} inputMode="numeric" maxLength={4} />
          <div className="flex items-end gap-2">
            <Field label="Onde" name="item_place" optional defaultValue={item.place ?? ""} maxLength={120} className="flex-1" />
            <button type="button" aria-label={`Retirar ${item.title || "item"}`} onClick={() => setRows(rows.filter((r) => r.key !== key))}
              className="grid size-12 shrink-0 place-items-center rounded-full text-danger hover:bg-danger-soft"><Trash2 className="size-5" aria-hidden="true" /></button>
          </div>
        </div>
      ))}
      <button type="button" disabled={rows.length >= 40} className={`${buttonClass("quiet", "sm")} justify-self-start`}
        onClick={() => setRows([...rows, { key: counter.current++, item: { kind: "course", title: "", place: null, year: null } }])}><Plus className="size-4" aria-hidden="true" />Adicionar</button>
    </fieldset>
  );
}

/** Escolhe e envia uma foto na hora. Também retira a atual. */
export function PhotoPicker({ action, has, label, fields = {} }: {
  action: (data: FormData) => Promise<{ error?: string }>; has: boolean; label: string; fields?: Record<string, string>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const send = (file?: File) => start(async () => {
    const data = new FormData();
    for (const [k, v] of Object.entries(fields)) data.set(k, v);
    if (file) data.set("photo", await shrink(file));
    const r = await action(data).catch(() => ({ error: "Não conseguimos enviar. Use uma foto menor e tente de novo." }));
    setError(r.error);
    if (input.current) input.current.value = "";
  });
  return (
    <div className="grid justify-items-start gap-2">
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => input.current?.click()} className={buttonClass("quiet", "sm")}>
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Camera className="size-4" aria-hidden="true" />}{has ? "Trocar" : "Escolher"} {label}
        </button>
        {has && <button type="button" disabled={pending} onClick={() => send()} className={buttonClass("subtle", "sm")}>Retirar</button>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
