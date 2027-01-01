"use client";

import { Heart, LoaderCircle, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { addComment, addEventComment, deleteComment, likeComment, loadComments, loadEventComments } from "@/app/(social)/actions";
import { Notice } from "@/components/ui/form";
import { Avatar } from "@/components/ui/page";
import { since } from "@/lib/social/labels";
import type { Comment } from "@/lib/social/types";
import type { Me } from "./composer";
import { ReportModal } from "./report-form";

/** A mesma conversa serve a publicações e a eventos. */
export function Comments({ on = "post", post, me, canReply, onCount }: {
  on?: "post" | "event"; post: string; me: Me; canReply: boolean; onCount?: (n: number) => void;
}) {
  const [list, setList] = useState<Comment[]>();
  const [error, setError] = useState<string>();
  const [replyTo, setReplyTo] = useState<Comment>();
  const [reporting, setReporting] = useState<string>();
  const count = useRef(onCount);
  useEffect(() => { count.current = onCount; });
  useEffect(() => {
    let alive = true;
    (on === "event" ? loadEventComments : loadComments)(post).then((r) => {
      if (!alive) return;
      if (r.error !== undefined) setError(r.error); else { setList(r.data); count.current?.(r.data.length); }
    }, () => alive && setError("Não conseguimos carregar os comentários."));
    return () => { alive = false; };
  }, [on, post]);

  const update = (next: Comment[]) => { setList(next); onCount?.(next.length); };
  async function like(c: Comment) {
    const flip = (x: Comment) => (x.id === c.id ? { ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) } : x);
    setList((old) => old?.map(flip));
    const r = await likeComment(c.id, !c.liked).catch(() => ({ error: "Sem conexão. Tente de novo." }));
    if (r.error) { setList((old) => old?.map(flip)); setError(r.error); }
  }
  async function remove(c: Comment) {
    const r = await deleteComment(c.id).catch(() => ({ error: "Sem conexão. Tente de novo." }));
    if (r.error) setError(r.error); else update(list!.filter((x) => x.id !== c.id && x.parent_id !== c.id));
  }

  const item = (c: Comment) => (
    <div className="flex gap-2.5">
      <Avatar name={c.author.name} src={c.author.avatar} className="size-9 text-xs" />
      <div className="min-w-0 flex-1">
        <div className="w-fit max-w-full rounded-2xl rounded-tl-md bg-sunken px-3.5 py-2.5">
          <p className="text-sm"><Link href={`/perfil/${c.author.id}`} className="font-semibold hover:underline">{c.author.name}</Link> <span className="text-soft">{c.author.company}</span></p>
          <p className="mt-0.5 break-words whitespace-pre-wrap">{c.body}</p>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center text-sm text-soft">
          <time dateTime={c.created_at} className="px-2" suppressHydrationWarning>{since(c.created_at)}</time>
          <button type="button" aria-pressed={c.liked} aria-label={`Curtir comentário de ${c.author.name}`} onClick={() => like(c)}
            className={`inline-flex min-h-9 items-center gap-1 rounded-full px-2 font-semibold hover:bg-sunken ${c.liked ? "text-accent" : ""}`}>
            <Heart className={`size-4 ${c.liked ? "fill-current" : ""}`} aria-hidden="true" />{c.likes > 0 && c.likes}
          </button>
          {canReply && <button type="button" onClick={() => setReplyTo(c)} className="min-h-9 rounded-full px-2 font-semibold hover:bg-sunken">Responder</button>}
          {c.mine
            ? <button type="button" onClick={() => remove(c)} className="min-h-9 rounded-full px-2 font-semibold hover:bg-sunken">Excluir</button>
            : <button type="button" onClick={() => setReporting(c.id)} className="min-h-9 rounded-full px-2 font-semibold hover:bg-sunken">Denunciar</button>}
        </div>
      </div>
    </div>
  );

  return (
    <div className="grid gap-4 border-t border-line pt-4">
      {error && <Notice tone="error">{error}</Notice>}
      {!list && !error && <p role="status" className="flex items-center gap-2 text-sm text-soft"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Carregando comentários…</p>}
      {list && list.length > 0 && (
        <ul className="grid gap-3" aria-label="Comentários">
          {list.filter((c) => !c.parent_id).map((c) => {
            const replies = list.filter((r) => r.parent_id === c.id);
            return (
              <li key={c.id}>
                {item(c)}
                {replies.length > 0 && <ul className="mt-2 ml-5 grid gap-2 border-l-2 border-line pl-4" aria-label={`Respostas a ${c.author.name}`}>{replies.map((r) => <li key={r.id}>{item(r)}</li>)}</ul>}
              </li>
            );
          })}
        </ul>
      )}
      {canReply && list && (
        <CommentForm key={replyTo?.id ?? "new"} me={me} replyTo={replyTo} onCancel={() => setReplyTo(undefined)}
          send={async (body) => {
            const r = await (on === "event" ? addEventComment : addComment)(post, replyTo?.id ?? null, body).catch(() => ({ error: "Sem conexão. Seu texto continua aqui: tente de novo." }) as const);
            if (r.error !== undefined) return r.error;
            update([...list, r.data]); setReplyTo(undefined); setError(undefined);
          }} />
      )}
      {reporting && <ReportModal type="comment" id={reporting} open onClose={() => setReporting(undefined)} />}
    </div>
  );
}

function CommentForm({ me, replyTo, onCancel, send }: { me: Me; replyTo?: Comment; onCancel: () => void; send: (body: string) => Promise<string | undefined> }) {
  const id = useId();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-2" aria-busy={pending} onSubmit={(e) => {
      e.preventDefault();
      if (!body.trim() || pending) return;
      start(async () => { const failed = await send(body); if (failed) setError(failed); else setBody(""); });
    }}>
      {replyTo && (
        <p className="text-sm text-soft">Respondendo a {replyTo.author.name} <button type="button" onClick={onCancel} className="min-h-6 font-semibold text-accent hover:underline">Cancelar</button></p>
      )}
      <div className="flex items-end gap-2.5">
        <Avatar name={me.display_name} src={me.avatar} className="size-9 text-xs" />
        <label htmlFor={id} className="sr-only">{replyTo ? `Resposta a ${replyTo.author.name}` : "Comentário"}</label>
        <textarea id={id} rows={1} value={body} maxLength={1500} autoFocus={Boolean(replyTo)} onChange={(e) => setBody(e.target.value)}
          placeholder={replyTo ? "Escreva sua resposta" : "Escreva um comentário"} className="grow min-h-11 w-full min-w-0 flex-1 resize-none rounded-2xl bg-sunken px-4 py-2.5 placeholder:text-soft" />
        <button type="submit" aria-label="Enviar comentário" disabled={pending || !body.trim()}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-action text-on-action hover:bg-action-hover disabled:bg-sunken disabled:text-soft">
          {pending ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <SendHorizontal className="size-5" aria-hidden="true" />}
        </button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}
