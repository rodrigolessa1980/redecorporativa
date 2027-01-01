import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Cursor, FeedPage, FeedQuery, MyProfile } from "./types";

/** Leitura por RPC. Falha vira a tela de erro, nunca uma lista vazia que pareça verdade. */
export async function read<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const db = await createClient();
  const { data, error } = await db.rpc(name, args);
  // Endereço com identificador malformado é o mesmo que não encontrado.
  if (error?.code === "22P02") return null as T;
  if (error) throw new Error(`Falha ao carregar ${name}: ${error.code}`);
  return data as T;
}

export const feedPage = (q: FeedQuery, cursor: Cursor = null) => read<FeedPage>("feed", {
  p_space: q.space ?? null, p_author: q.author ?? null, p_community: q.community ?? null, p_saved: q.saved ?? false,
  p_before: cursor?.at ?? null, p_before_id: cursor?.id ?? null,
});

export const myProfile = cache(() => read<MyProfile>("my_profile"));
