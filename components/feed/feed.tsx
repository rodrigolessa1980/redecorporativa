"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { loadFeed } from "@/app/(social)/actions";
import { buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/form";
import { Empty } from "@/components/ui/page";
import type { FeedPage, FeedQuery, Post } from "@/lib/social/types";
import { Composer, type Me } from "./composer";
import { PostCard } from "./post-card";

type Props = {
  initial: FeedPage; query: FeedQuery; me: Me; empty: { title: string; text: string };
  community?: { id: string; name: string; members_only: boolean }; compose?: boolean; children?: React.ReactNode;
};

/** Publicar, filtrar e ler. Os filhos ficam entre a caixa de publicação e a lista. */
export function Feed({ initial, query, me, empty, community, compose = true, children }: Props) {
  const [posts, setPosts] = useState(initial.posts);
  const [next, setNext] = useState(initial.next);
  const [note, setNote] = useState<{ tone: "ok" | "error"; text: string }>();
  const [pending, start] = useTransition();

  function add(post: Post) {
    const fits = (!query.space || query.space === post.space) && (!query.author || query.author === post.author.id)
      && (!query.community || query.community === post.community?.id) && !query.saved;
    if (fits) setPosts((old) => [post, ...old]);
    setNote({ tone: "ok", text: fits ? "Publicado." : "Publicado. Você encontra em seu perfil." });
  }
  const more = () => start(async () => {
    const r = await loadFeed(query, next).catch(() => ({ error: "Sem conexão. Tente de novo." }) as const);
    if (r.error !== undefined) return setNote({ tone: "error", text: r.error });
    setPosts((old) => [...old, ...r.data.posts.filter((p) => !old.some((o) => o.id === p.id))]);
    setNext(r.data.next);
  });

  return (
    <div className="grid gap-4 sm:gap-5">
      {compose && <Composer me={me} space={query.space} community={community} onPosted={add} />}
      {children}
      {note && <Notice tone={note.tone}>{note.text}</Notice>}
      {posts.length === 0 ? <Empty title={empty.title}>{empty.text}</Empty> : (
        <ul className="feed grid gap-4 sm:gap-5" aria-label="Publicações">
          {posts.map((post) => (
            <li key={post.id}>
              <PostCard post={post} me={me} onShared={add}
                onChange={(p) => setPosts((old) => old.map((o) => (o.id === p.id ? p : o)))}
                onGone={() => { setPosts((old) => old.filter((o) => o.id !== post.id)); setNote({ tone: "ok", text: "Publicação excluída." }); }} />
            </li>
          ))}
        </ul>
      )}
      {next && (
        <button type="button" onClick={more} disabled={pending} className={`${buttonClass("quiet")} justify-self-center`}>
          {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}Carregar mais
        </button>
      )}
    </div>
  );
}

export function SinglePost({ initial, me }: { initial: Post; me: Me }) {
  const router = useRouter();
  const [post, setPost] = useState(initial);
  return <PostCard post={post} me={me} full onChange={setPost} onShared={(p) => router.push(`/publicacao/${p.id}`)} onGone={() => router.push("/inicio")} />;
}

export function NewPost({ me }: { me: Me }) {
  const router = useRouter();
  return <Composer me={me} open onPosted={(p) => router.push(`/publicacao/${p.id}`)} />;
}
