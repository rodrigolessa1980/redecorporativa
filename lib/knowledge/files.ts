import "server-only";
import { createClient } from "@/lib/supabase/server";
import { dropImages, ImageError, storeImages } from "@/lib/social/images";
import { detect, DOCUMENTS } from "./detect";

export type Stored = { path: string; name: string; width?: number; height?: number; alt?: string | null };
const clean = (name: string) => name.replace(/[\u0000-\u001f\u007f/\\]/g, "").trim().slice(-120) || "arquivo";

/** Fotos são regravadas em WebP. Documentos são guardados como vieram, depois de conferido o conteúdo. */
export async function storeFiles(files: File[], alts: string[]): Promise<Stored[]> {
  const ready = await Promise.all(files.map(async (file, i) => {
    if (file.type.startsWith("image/")) return { file, alt: alts[i] ?? "" };
    const bytes = Buffer.from(await file.arrayBuffer()), ext = detect(file.name, bytes);
    if (!ext) throw new ImageError(`Não aceitamos “${clean(file.name)}”. Use fotos, PDF, Excel, Word, PowerPoint sem macros, CSV ou TXT.`);
    return { file, bytes, ext };
  }));
  const stored: Stored[] = [];
  try {
    for (const r of ready) {
      if (!r.bytes) {
        const [m] = await storeImages("documents", [r.file], [r.alt]);
        stored.push({ ...m, name: clean(r.file.name) });
        continue;
      }
      const db = await createClient();
      const [{ data: me }, { data: org }] = await Promise.all([db.rpc("my_context"), db.from("organizations").select("id").single()]);
      if (!me || !org) throw new ImageError("Sua sessão terminou. Entre novamente.");
      const path = `${org.id}/${me.user_id}/${crypto.randomUUID()}.${r.ext}`;
      const { error } = await db.storage.from("documents").upload(path, r.bytes, { contentType: DOCUMENTS[r.ext], cacheControl: "300" });
      if (error) throw new ImageError("Não conseguimos enviar o anexo. Tente de novo.");
      stored.push({ path, name: clean(r.file.name) });
    }
    return stored;
  } catch (e) {
    await dropFiles(stored);
    throw e;
  }
}
export const dropFiles = (files: Stored[]) => dropImages("documents", files.map((f) => f.path));
