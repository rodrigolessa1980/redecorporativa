"use client";

import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPost } from "@/app/(social)/actions";
import { buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/form";
import { Avatar } from "@/components/ui/page";
import { audienceOptions, KINDS, SPACES } from "@/lib/social/labels";
import type { Post, Space } from "@/lib/social/types";
import { MAX_UPLOAD, shrink } from "./shrink";

export type Me = { user_id: string; display_name: string; avatar: string | null; branch: string | null; department: string | null };
type Photo = { file: File; url: string; alt: string };

export function Composer({ me, space = "personal", community, open: startOpen = false, onPosted }: {
  me: Me; space?: Space; community?: { id: string; name: string; members_only: boolean }; open?: boolean; onPosted: (post: Post) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(startOpen);
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState<string>();
  const [round, setRound] = useState(0);
  // Enquanto a foto é reduzida ela ainda não está na lista, e publicar a deixaria para trás.
  const [reading, setReading] = useState(false);
  const [pending, start] = useTransition();
  const request = useRef("");
  const files = useRef<HTMLInputElement>(null);
  const live = useRef<Photo[]>([]);
  useEffect(() => { live.current = photos; }, [photos]);
  useEffect(() => () => live.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  async function pick(list: FileList | null) {
    setError(undefined);
    request.current = "";
    const chosen = [...(list ?? [])].slice(0, 4 - photos.length);
    if ((list?.length ?? 0) > chosen.length) setError("São até 4 fotos por publicação. Ficamos com as primeiras.");
    setReading(true);
    const ready = await Promise.all(chosen.map(shrink));
    setReading(false);
    setPhotos((old) => [...old, ...ready.map((file) => ({ file, url: URL.createObjectURL(file), alt: "" }))].slice(0, 4));
    if (files.current) files.current.value = "";
  }
  function drop(photo: Photo) {
    URL.revokeObjectURL(photo.url);
    request.current = "";
    setPhotos((old) => old.filter((p) => p !== photo));
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!body.trim() && photos.length === 0) return setError("Escreva algo ou escolha uma foto.");
    if (photos.reduce((n, p) => n + p.file.size, 0) > MAX_UPLOAD) return setError("As fotos juntas passam de 4,5 MB. Retire uma e tente de novo.");
    // A mesma chave acompanha novas tentativas deste texto, então uma falha de rede não publica em dobro.
    request.current ||= crypto.randomUUID();
    const data = new FormData(event.currentTarget);
    data.set("request", request.current);
    for (const p of photos) { data.append("photos", p.file); data.append("alts", p.alt); }
    setError(undefined);
    start(async () => {
      const r = await createPost(data).catch(() => ({ error: "Sem conexão com o servidor. Seu texto continua aqui: tente de novo." }) as const);
      if (r.error !== undefined) return setError(r.error);
      request.current = "";
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      setPhotos([]); setBody(""); setOpen(startOpen); setRound((n) => n + 1);
      onPosted(r.data);
    });
  }

  return (
    <form key={round} onSubmit={submit} aria-label="Nova publicação" aria-busy={pending} className="card p-4 sm:p-5">
      <div className="flex gap-3">
        <Avatar name={me.display_name} src={me.avatar} className="size-11" />
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="sr-only">O que você quer contar</label>
          <textarea id={id} name="body" rows={open ? 3 : 1} value={body} maxLength={5000} onFocus={() => setOpen(true)}
            onChange={(e) => { setBody(e.target.value); request.current = ""; }}
            placeholder={community ? `Conte algo para ${community.name}` : "O que você quer contar?"}
            className={`grow block w-full resize-none rounded-2xl bg-sunken px-4 py-2.5 placeholder:text-soft ${open ? "min-h-24" : "min-h-11"}`} />
        </div>
      </div>

      {photos.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Fotos escolhidas">
          {photos.map((p, i) => (
            <li key={p.url} className="grid gap-1.5">
              <span className="relative block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="aspect-square w-full rounded-xl object-cover" />
                <button type="button" aria-label={`Retirar foto ${i + 1}`} onClick={() => drop(p)}
                  className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-deep/80 text-white hover:bg-deep"><X className="size-4" aria-hidden="true" /></button>
              </span>
              <input aria-label={`Descrição da foto ${i + 1}, para quem não enxerga`} placeholder="Descrever a foto" maxLength={200} value={p.alt}
                onChange={(e) => setPhotos((old) => old.map((x) => (x === p ? { ...x, alt: e.target.value } : x)))}
                className="w-full rounded-lg bg-sunken px-2.5 py-1.5 text-sm placeholder:text-soft" />
            </li>
          ))}
        </ul>
      )}
      {community && <input type="hidden" name="community" value={community.id} />}
      <input ref={files} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => pick(e.target.files)} />

      {open && (
        <div className="mt-4 grid gap-4 border-t border-line pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <fieldset className="flex rounded-full bg-sunken p-1">
              <legend className="sr-only">Onde aparece</legend>
              {SPACES.map((s) => (
                <label key={s.value} className="flex min-h-9 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold text-soft has-checked:bg-surface has-checked:text-ink has-checked:shadow-card has-focus-visible:outline-3 has-focus-visible:outline-accent">
                  <input type="radio" name="space" value={s.value} defaultChecked={s.value === space} className="sr-only" />{s.label}
                </label>
              ))}
            </fieldset>
            <Chip label="Tipo" name="kind" options={KINDS} />
            {community
              ? <span className="px-2 text-sm text-soft">{community.members_only ? "Só participantes veem" : "Todo o grupo vê"}</span>
              : <Chip label="Quem pode ver" name="audience" options={audienceOptions(me)} />}
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex items-center justify-between gap-3">
            <button type="button" disabled={photos.length >= 4 || pending} onClick={() => files.current?.click()} className={buttonClass("quiet", "sm")}>
              <ImagePlus className="size-4.5 text-accent" aria-hidden="true" />Fotos
            </button>
            <div className="flex gap-2">
              {!startOpen && !body && photos.length === 0 && <button type="button" onClick={() => setOpen(false)} className={buttonClass("quiet", "sm")}>Cancelar</button>}
              <button type="submit" disabled={pending || reading} className={buttonClass("primary", "sm")}>
                {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}{pending ? "Publicando…" : "Publicar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

export function Chip({ label, name, options, defaultValue }: { label: string; name: string; options: { value: string; label: string }[]; defaultValue?: string }) {
  return (
    <select aria-label={label} name={name} defaultValue={defaultValue ?? options[0].value}
      className="min-h-11 max-w-full rounded-full border border-line bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-sunken">
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
