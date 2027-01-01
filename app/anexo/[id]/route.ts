import { createClient } from "@/lib/supabase/server";

/** Entrega o anexo com a sessão de quem pede. Foto abre na página; documento sempre é baixado, nunca aberto dentro do sistema. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  if (!/^[0-9a-f-]{36}$/.test(id)) return missing;
  const db = await createClient();
  const { data: file } = await db.rpc("get_attachment", { p_id: id });
  if (!file) return missing;
  const { data, error } = await db.storage.from("documents").download(file.path);
  if (error) return missing;
  const name = encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(data, {
    headers: {
      "content-type": file.mime, "cache-control": "private, max-age=300", "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff",
      "content-disposition": file.mime === "image/webp" ? "inline" : `attachment; filename*=UTF-8''${name}`,
    },
  });
}
