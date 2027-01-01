"use client";

import { Award, Building2, Globe2, Lock, Sparkles, UserRoundCheck, Users } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Avatar } from "@/components/ui/page";
import { AUDIENCE_SEEN, mediaUrl, since } from "@/lib/social/labels";
import type { Audience, Media, SharedPost } from "@/lib/social/types";

const AUDIENCE_ICON: Record<Audience, typeof Lock> = {
  organization: Globe2, company: Building2, branch: Building2, department: Building2, connections: UserRoundCheck, only_me: Lock, community: Users,
};

export function PostHeader({ post, link = true, small = false }: { post: SharedPost; link?: boolean; small?: boolean }) {
  const Icon = post.community && !post.community.members_only ? Globe2 : AUDIENCE_ICON[post.audience];
  const seen = post.community ? (post.community.members_only ? "Só participantes" : "Todo o grupo") : AUDIENCE_SEEN[post.audience];
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Avatar name={post.author.name} src={post.author.avatar} className={small ? "size-9 text-sm" : "size-11"} />
      <div className="min-w-0">
        <p className="leading-snug">
          <Link href={`/perfil/${post.author.id}`} className="font-semibold hover:underline">{post.author.name}</Link>
          {post.community && <> <span className="text-soft">em</span> <Link href={`/comunidades/${post.community.id}`} className="font-semibold hover:underline">{post.community.name}</Link></>}
        </p>
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-soft">
          <span>{post.author.company}</span><span aria-hidden="true">·</span>
          <Link href={link ? `/publicacao/${post.id}` : "#conteudo"} className="inline-flex min-h-6 items-center hover:underline"><time dateTime={post.created_at} suppressHydrationWarning>{since(post.created_at)}</time></Link>
          <span title={seen} className="inline-flex"><Icon className="size-3.5" aria-hidden="true" /><span className="sr-only">{seen}</span></span>
          {post.edited && <span>· editada</span>}
        </p>
      </div>
    </div>
  );
}

const LONG = 480;
export function PostBody({ post, full = false }: { post: SharedPost; full?: boolean }) {
  const [open, setOpen] = useState(full);
  const long = post.body.length > LONG + 80;
  const big = !post.media.length && post.body.length > 0 && post.body.length <= 90 && post.kind === "post";
  return (
    <>
      {post.kind !== "post" && (
        <p className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${post.kind === "achievement" ? "bg-amber-soft text-amber" : "bg-tint text-accent"}`}>
          {post.kind === "achievement" ? <Award className="size-4" aria-hidden="true" /> : <Sparkles className="size-4" aria-hidden="true" />}
          {post.kind === "achievement" ? (post.space === "personal" ? "Conquista pessoal" : "Conquista profissional") : "Recomendação"}
        </p>
      )}
      {post.body && (
        <p className={`break-words whitespace-pre-wrap ${big ? "font-display text-2xl leading-snug font-semibold tracking-tight" : "leading-relaxed"}`}>
          {long && !open ? `${post.body.slice(0, LONG).replace(/\s+\S*$/, "")}… ` : post.body}
          {long && !open && <button type="button" onClick={() => setOpen(true)} className="min-h-6 font-semibold text-accent hover:underline">Ler tudo</button>}
        </p>
      )}
      <Gallery media={post.media} author={post.author.name} />
    </>
  );
}

function Gallery({ media, author }: { media: Media[]; author: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState<Media>();
  if (!media.length) return null;
  const n = media.length;
  const alt = (m: Media, i: number) => m.alt ?? `Foto ${n > 1 ? `${i + 1} ` : ""}de ${author}`;
  return (
    <>
      <div className={`grid gap-1 overflow-hidden rounded-2xl ${n > 1 ? "grid-cols-2" : ""}`}>
        {media.map((m, i) => (
          <button key={m.path} type="button" aria-label={`Ampliar: ${alt(m, i)}`} onClick={() => { setShown(m); dialog.current?.showModal(); }}
            className={`block overflow-hidden bg-sunken focus-visible:-outline-offset-3 ${n === 3 && i === 0 ? "col-span-2" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl("posts", m.path)} alt="" width={m.width} height={m.height} loading="lazy" decoding="async"
              className={`w-full object-cover ${n === 1 ? "max-h-[34rem]" : n === 3 && i === 0 ? "aspect-[2/1]" : "aspect-square"}`} />
          </button>
        ))}
      </div>
      <dialog ref={dialog} aria-label="Foto ampliada" onClick={() => dialog.current?.close()} onClose={() => setShown(undefined)}
        className="modal !w-fit !max-w-[94vw] !rounded-2xl !border-0 !bg-transparent">
        {shown && (
          <button type="button" aria-label="Fechar foto" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl("posts", shown.path)} alt={shown.alt ?? ""} width={shown.width} height={shown.height} className="max-h-[88dvh] w-auto rounded-2xl object-contain" />
          </button>
        )}
      </dialog>
    </>
  );
}
