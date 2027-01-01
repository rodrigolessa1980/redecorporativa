"use client";

import { Bookmark, Ellipsis, EyeOff, Flag, LoaderCircle, MessageCircle, Pencil, Repeat2, SmilePlus, Eye, ThumbsUp, Trash2 } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";
import { createPost, editPost, react, savePost, setPostStatus } from "@/app/(social)/actions";
import { buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { audienceOptions, REACTIONS } from "@/lib/social/labels";
import type { Audience, Post, Reaction } from "@/lib/social/types";
import { Comments } from "./comments";
import { Chip, type Me } from "./composer";
import { PostBody, PostHeader } from "./post-body";
import { ReportModal } from "./report-form";

const OFFLINE = { error: "Sem conexão com o servidor. Tente de novo." } as const;
type Panel = "edit" | "delete" | "share" | "report" | null;

export function PostCard({ post, me, full = false, onChange, onShared, onGone }: {
  post: Post; me: Me; full?: boolean; onChange: (post: Post) => void; onShared: (post: Post) => void; onGone: () => void;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const [showComments, setShowComments] = useState(full);
  const [error, setError] = useState<string>();
  const hidden = post.status === "hidden";
  const total = Object.values(post.reactions).reduce((a, b) => a + b, 0);
  const mine = REACTIONS.find((r) => r.value === post.my_reaction);
  const menu = useId(), picker = useId();

  async function choose(kind: Reaction | null) {
    const before = post;
    const reactions = { ...post.reactions };
    if (post.my_reaction) reactions[post.my_reaction] = (reactions[post.my_reaction] ?? 1) - 1;
    if (kind) reactions[kind] = (reactions[kind] ?? 0) + 1;
    for (const k of Object.keys(reactions) as Reaction[]) if (!reactions[k]) delete reactions[k];
    onChange({ ...post, reactions, my_reaction: kind });
    const r = await react(post.id, kind).catch(() => OFFLINE);
    if (r.error) { onChange(before); setError(r.error); }
  }
  async function save() {
    onChange({ ...post, saved: !post.saved });
    const r = await savePost(post.id, !post.saved).catch(() => OFFLINE);
    if (r.error) { onChange(post); setError(r.error); }
  }
  async function status(next: "published" | "hidden") {
    const r = await setPostStatus(post.id, next).catch(() => OFFLINE);
    if (r.error) setError(r.error); else onChange({ ...post, status: next });
  }

  const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-sunken";
  const row = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-sunken";
  return (
    <article aria-label={`Publicação de ${post.author.name}`} className="card p-4 sm:p-5">
      <div className="flex items-start gap-2">
        <PostHeader post={post} link={!full} />
        <button type="button" popoverTarget={menu} aria-label="Mais opções" className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full text-soft hover:bg-sunken"><Ellipsis className="size-5" aria-hidden="true" /></button>
        <div id={menu} popover="auto" className="pop w-60" onClick={(e) => e.currentTarget.hidePopover()}>
          {post.mine ? (
            <>
              <button type="button" className={row} onClick={() => setPanel("edit")}><Pencil className="size-4.5 text-soft" aria-hidden="true" />Editar</button>
              {hidden
                ? <button type="button" className={row} onClick={() => status("published")}><Eye className="size-4.5 text-soft" aria-hidden="true" />Mostrar de novo</button>
                : <button type="button" className={row} onClick={() => status("hidden")}><EyeOff className="size-4.5 text-soft" aria-hidden="true" />Guardar só para mim</button>}
              <button type="button" className={`${row} text-danger`} onClick={() => setPanel("delete")}><Trash2 className="size-4.5" aria-hidden="true" />Excluir</button>
            </>
          ) : <button type="button" className={row} onClick={() => setPanel("report")}><Flag className="size-4.5 text-soft" aria-hidden="true" />Denunciar</button>}
        </div>
      </div>

      <div className="mt-3.5 grid justify-items-start gap-3.5 *:w-full *:[p.inline-flex]:w-fit">
        {hidden && <p className="inline-flex items-center gap-2 rounded-full bg-sunken px-3 py-1 text-sm font-semibold text-soft"><EyeOff className="size-4" aria-hidden="true" />Guardada: só você vê</p>}
        <PostBody post={post} full={full} />
        {post.is_share && (post.shared ? (
          <div className="grid gap-3 rounded-2xl border border-line p-4"><PostHeader post={post.shared} small /><PostBody post={post.shared} /></div>
        ) : <p className="rounded-2xl bg-sunken px-4 py-3 text-soft">A publicação original não está disponível para você.</p>)}
      </div>

      {(total > 0 || post.comments > 0) && (
        <div className="mt-3.5 flex items-center justify-between gap-3 text-sm text-soft">
          <p>
            {total > 0 && <><span aria-hidden="true" className="mr-1.5">{REACTIONS.filter((r) => post.reactions[r.value]).map((r) => r.emoji).join("")}</span>
              <span className="sr-only">{REACTIONS.filter((r) => post.reactions[r.value]).map((r) => `${r.label}: ${post.reactions[r.value]}`).join(", ")}. Total: </span>{total}</>}
          </p>
          {post.comments > 0 && <button type="button" onClick={() => setShowComments(true)} className="min-h-6 hover:underline">{post.comments} {post.comments === 1 ? "comentário" : "comentários"}</button>}
        </div>
      )}

      <div className="mt-2.5 flex items-center border-t border-line pt-1.5 text-soft">
        <button type="button" aria-pressed={Boolean(mine)} onClick={() => choose(mine ? null : "like")} className={`${action} ${mine ? "text-accent" : ""}`}>
          {mine ? <span aria-hidden="true" className="text-lg leading-none">{mine.emoji}</span> : <ThumbsUp className="size-5" aria-hidden="true" />}
          <span className="max-sm:sr-only">{mine?.label ?? "Curtir"}</span>
        </button>
        <button type="button" popoverTarget={picker} aria-label="Escolher outra reação" className="grid size-11 place-items-center rounded-full hover:bg-sunken"><SmilePlus className="size-5" aria-hidden="true" /></button>
        <div id={picker} popover="auto" className="pop pop-start !rounded-full" onClick={(e) => e.currentTarget.hidePopover()}>
          <div className="flex">
            {REACTIONS.map((r) => (
              <button key={r.value} type="button" aria-label={r.label} title={r.label} aria-pressed={post.my_reaction === r.value} onClick={() => choose(post.my_reaction === r.value ? null : r.value)}
                className="grid size-12 place-items-center rounded-full text-2xl transition-transform hover:bg-sunken motion-safe:hover:-translate-y-0.5 aria-pressed:bg-tint"><span aria-hidden="true">{r.emoji}</span></button>
            ))}
          </div>
        </div>
        <button type="button" aria-expanded={showComments} onClick={() => setShowComments((v) => !v)} className={action}><MessageCircle className="size-5" aria-hidden="true" /><span className="max-sm:sr-only">Comentar</span></button>
        {!hidden && <button type="button" onClick={() => setPanel("share")} className={action}><Repeat2 className="size-5" aria-hidden="true" /><span className="max-sm:sr-only">Compartilhar</span></button>}
        <button type="button" aria-pressed={post.saved} aria-label="Salvar para ver depois" onClick={save} className={`ml-auto grid size-11 place-items-center rounded-full hover:bg-sunken ${post.saved ? "text-accent" : ""}`}>
          <Bookmark className={`size-5 ${post.saved ? "fill-current" : ""}`} aria-hidden="true" />
        </button>
      </div>

      {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
      {showComments && <div className="mt-2"><Comments post={post.id} me={me} canReply={!hidden} onCount={(n) => { if (n !== post.comments) onChange({ ...post, comments: n }); }} /></div>}

      <Modal open={panel === "edit"} onClose={() => setPanel(null)} title="Editar publicação">
        <PostForm me={me} post={post} button="Salvar" onDone={() => setPanel(null)} run={async (body, audience) => {
          const r = await editPost(post.id, body, audience).catch(() => OFFLINE);
          if (r.error !== undefined) return r.error;
          onChange(r.data);
        }} />
      </Modal>
      <Modal open={panel === "share"} onClose={() => setPanel(null)} title="Compartilhar" description="Quem não pode ver a publicação original continua sem ver.">
        <PostForm me={me} button="Compartilhar" onDone={() => setPanel(null)} run={async (body, audience, request) => {
          const data = new FormData();
          for (const [k, v] of Object.entries({ request, body, audience, space: post.space, shared: post.id })) data.set(k, v);
          const r = await createPost(data).catch(() => OFFLINE);
          if (r.error !== undefined) return r.error;
          onShared(r.data);
        }} />
      </Modal>
      <Modal open={panel === "delete"} onClose={() => setPanel(null)} title="Excluir publicação?" description="Ela deixa de aparecer para todos, com os comentários. Não dá para desfazer.">
        <Confirm label="Excluir" run={async () => {
          const r = await setPostStatus(post.id, "deleted").catch(() => OFFLINE);
          if (r.error) return r.error;
          setPanel(null); onGone();
        }} />
      </Modal>
      <ReportModal type="post" id={post.id} open={panel === "report"} onClose={() => setPanel(null)} />
    </article>
  );
}

function PostForm({ me, post, button, run, onDone }: {
  me: Me; post?: Post; button: string; run: (body: string, audience: Audience, request: string) => Promise<string | undefined>; onDone: () => void;
}) {
  const id = useId();
  const request = useRef("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-4" aria-busy={pending} onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const data = new FormData(e.currentTarget);
      request.current ||= crypto.randomUUID();
      start(async () => {
        const failed = await run(String(data.get("body")), String(data.get("audience") ?? "community") as Audience, request.current);
        if (failed) setError(failed); else onDone();
      });
    }}>
      <label htmlFor={id} className="sr-only">{post ? "Texto" : "Seu comentário sobre a publicação"}</label>
      <textarea id={id} name="body" rows={4} maxLength={5000} defaultValue={post?.body} placeholder={post ? undefined : "Diga algo, se quiser"} className="field grow min-h-28" />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {post?.community ? <span /> : <Chip label="Quem pode ver" name="audience" options={audienceOptions(me)} defaultValue={post?.audience} />}
        <button type="submit" disabled={pending} className={buttonClass()}>{pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}{button}</button>
      </div>
    </form>
  );
}

export function Confirm({ label, run }: { label: string; run: () => Promise<string | undefined> }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4">
      {error && <Notice tone="error">{error}</Notice>}
      <button type="button" disabled={pending} onClick={() => start(async () => setError(await run()))} className={`${buttonClass("danger")} justify-self-start`}>
        {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}{label}
      </button>
    </div>
  );
}
