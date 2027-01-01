"use client";

import { ImagePlus, LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { saveEvent } from "@/app/(social)/actions";
import { shrink } from "@/components/feed/shrink";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, Field, Select, TextArea } from "@/components/ui/form";
import { hour, isoDay, TIMEZONES } from "@/lib/social/dates";
import { CATEGORIES, mediaUrl } from "@/lib/social/labels";
import type { EventDetail } from "@/lib/social/types";

type Option = { value: string; label: string };

export function EventForm({ request, event: e, audiences, officialAudiences, communities, community, minDate }: {
  request: string; event?: EventDetail; audiences: Option[]; officialAudiences: Option[]; communities: { id: string; name: string }[]; community?: string; minDate: string;
}) {
  const [official, setOfficial] = useState(e?.official ?? false);
  const live = e?.status === "scheduled";
  const initial = e ? (e.community ? `community:${e.community.id}` : e.audience) : community ? `community:${community}` : audiences[0].value;
  const [audience, setAudience] = useState(initial);
  const allowed = official ? officialAudiences : audiences;
  const value = official && !allowed.some((a) => a.value === audience) ? allowed[0].value : audience;
  const who = useId();
  return (
    <ActionForm action={saveEvent} className="grid gap-6">
      {e && <input type="hidden" name="id" value={e.id} />}
      <input type="hidden" name="request" value={request} />

      <section className="card grid gap-5 p-5 sm:p-7" aria-labelledby="sobre">
        <h2 id="sobre" className="text-xl font-bold">O evento</h2>
        <CoverField current={e?.cover ?? null} />
        <Field label="Título" name="title" defaultValue={e?.title} minLength={3} maxLength={90} placeholder="Corrida leve no parque" />
        <TextArea label="Descrição" name="description" defaultValue={e?.description} minLength={10} maxLength={3000} hint="O que vai acontecer, para quem é e o que levar." />
        <Select label="Categoria" name="category" defaultValue={e?.category} options={CATEGORIES} className="sm:max-w-xs" />
      </section>

      <section className="card grid gap-5 p-5 sm:p-7" aria-labelledby="quando">
        <h2 id="quando" className="text-xl font-bold">Quando e onde</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Data" name="date" type="date" min={live ? undefined : minDate} defaultValue={e && isoDay(e.starts_at, e.timezone)} />
          <Field label="Início" name="start" type="time" defaultValue={e && hour(e.starts_at, e.timezone)} />
          <Field label="Término" name="end" type="time" defaultValue={e && hour(e.ends_at, e.timezone)} hint="Antes do início, vale para o dia seguinte." />
        </div>
        <div className="grid gap-5 sm:grid-cols-[1fr_14rem]">
          <Field label="Local" name="location" defaultValue={e?.location} minLength={2} maxLength={200} placeholder="Endereço, sala ou link da reunião" />
          <Select label="Horário de" name="timezone" defaultValue={e?.timezone} options={TIMEZONES} />
        </div>
      </section>

      <section className="card grid gap-5 p-5 sm:p-7" aria-labelledby="quem">
        <h2 id="quem" className="text-xl font-bold">Quem participa</h2>
        {(e ? e.official : officialAudiences.length > 0) && (
          <label className="flex cursor-pointer gap-3 rounded-2xl bg-sunken p-4">
            <input type="checkbox" name="official" checked={official} disabled={Boolean(e)} onChange={(x) => setOfficial(x.target.checked)} className="mt-1 size-5 shrink-0" />
            <span><span className="font-semibold">Evento oficial</span><span className="mt-0.5 block text-sm text-soft">Publicado em nome da empresa. Exige a verificação em duas etapas e fica registrado na auditoria.</span></span>
          </label>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid content-start gap-1.5">
            <label htmlFor={who} className="text-sm font-semibold">Para quem</label>
            <select id={who} name="audience" className="field" value={value} onChange={(x) => setAudience(x.target.value)} aria-describedby={`${who}-hint`}>
              {allowed.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              {!official && communities.length > 0 && <optgroup label="Comunidades">{communities.map((c) => <option key={c.id} value={`community:${c.id}`}>{c.name}</option>)}</optgroup>}
            </select>
            <p id={`${who}-hint`} className="text-sm text-soft">{value.startsWith("community") ? "Vê quem pode ler a comunidade." : "Não muda depois da primeira resposta."}</p>
          </div>
          <Field label="Vagas" name="capacity" optional inputMode="numeric" pattern="[0-9]{1,5}" title="Só números" defaultValue={e?.capacity ?? ""} hint="Em branco, não há limite. Com limite, a lista de espera é automática." />
        </div>
        <TextArea label="Combinados" name="rules" optional defaultValue={e?.rules ?? ""} maxLength={2000} hint="Regras de segurança, custos, o que não pode." />
      </section>
      <Buttons live={live} />
    </ActionForm>
  );
}

function Buttons({ live }: { live: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap gap-3">
      <button type="submit" name="intent" value="publish" className={`${buttonClass()} group in-aria-busy:opacity-60`} disabled={pending}>
        <LoaderCircle className="hidden size-4 animate-spin in-aria-busy:block" aria-hidden="true" />{live ? "Salvar alterações" : "Publicar evento"}
      </button>
      {!live && <button type="submit" name="intent" value="draft" className={buttonClass("quiet")} disabled={pending}>Salvar rascunho</button>}
    </div>
  );
}

function CoverField({ current }: { current: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [kept, setKept] = useState(current);
  const [preview, setPreview] = useState<string>();
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  async function pick(file?: File) {
    if (!file || !input.current) return;
    const small = await shrink(file);
    // A versão reduzida toma o lugar da original no próprio campo e segue com o formulário.
    const box = new DataTransfer();
    box.items.add(small);
    input.current.files = box.files;
    setPreview(URL.createObjectURL(small));
  }
  const src = preview ?? (kept ? mediaUrl("events", kept) : undefined);
  return (
    <div className="grid gap-2">
      <input type="hidden" name="cover" value={kept ?? ""} />
      <input ref={input} type="file" name="photo" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(x) => pick(x.target.files?.[0])} />
      <button type="button" onClick={() => input.current?.click()} className="relative grid aspect-[2/1] max-h-64 w-full place-items-center overflow-hidden rounded-2xl border border-dashed border-field bg-sunken font-semibold text-soft hover:text-ink sm:aspect-[3/1]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt="" className="absolute inset-0 size-full object-cover" />}
        <span className={`relative inline-flex items-center gap-2 ${src ? "rounded-full bg-deep/80 px-4 py-2.5 text-sm text-white" : ""}`}><ImagePlus className="size-5" aria-hidden="true" />{src ? "Trocar foto de capa" : "Escolher foto de capa"}</span>
      </button>
      {src
        ? <button type="button" className={`${buttonClass("subtle", "sm")} justify-self-start`} onClick={() => { setKept(null); setPreview(undefined); if (input.current) input.current.value = ""; }}>Retirar foto</button>
        : <p className="text-sm text-soft">Opcional. Sem foto, usamos a cor da categoria.</p>}
    </div>
  );
}
