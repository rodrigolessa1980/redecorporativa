import { createClient } from "@/lib/supabase/server";

const BUCKETS = ["avatars", "posts", "communities", "events"];

/** Entrega a foto com a sessão de quem pede: o banco decide a cada arquivo, sem link que funcione fora dela. */
export async function GET(_: Request, { params }: { params: Promise<{ bucket: string; path: string[] }> }) {
  const { bucket, path } = await params;
  const missing = new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  if (!BUCKETS.includes(bucket) || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(path.join("/"))) return missing;
  const db = await createClient();
  const { data, error } = await db.storage.from(bucket).download(path.join("/"));
  if (error) return missing;
  return new Response(data, {
    headers: {
      "content-type": "image/webp", "cache-control": "private, max-age=300", "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
