import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SinglePost } from "@/components/feed/feed";
import { composerMe } from "@/components/feed/home";
import { read } from "@/lib/social/data";
import type { Post } from "@/lib/social/types";

export const metadata: Metadata = { title: "Publicação" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await composerMe();
  const post = await read<Post | null>("get_post", { p_id: (await params).id });
  if (!post) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="sr-only">Publicação de {post.author.name}</h1>
      <SinglePost initial={post} me={me} />
    </div>
  );
}
