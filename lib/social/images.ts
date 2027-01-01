import "server-only";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";
import type { Media } from "./types";

export type Bucket = "avatars" | "posts" | "communities" | "events" | "documents";
const SIZES: Record<Bucket, { width: number; height: number; fit: "cover" | "inside" }> = {
  avatars: { width: 400, height: 400, fit: "cover" },
  communities: { width: 1600, height: 560, fit: "cover" },
  events: { width: 1600, height: 800, fit: "cover" },
  posts: { width: 1600, height: 1600, fit: "inside" },
  documents: { width: 1600, height: 1600, fit: "inside" },
};
const FORMATS = ["jpeg", "png", "webp", "avif", "heif", "gif"];

export class ImageError extends Error {}

/** Decodifica e grava de novo em WebP: confirma que é imagem de verdade e elimina localização e outros metadados. */
async function normalize(file: File, bucket: Bucket) {
  const size = SIZES[bucket];
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000 });
    if (!FORMATS.includes((await image.metadata()).format ?? "")) throw new Error("formato");
    return await image.rotate().resize({ ...size, withoutEnlargement: size.fit === "inside" }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  } catch {
    throw new ImageError("Não conseguimos ler uma das fotos. Use JPG, PNG ou WebP.");
  }
}

export async function storeImages(bucket: Bucket, files: File[], alts: string[] = []): Promise<Media[]> {
  const images = await Promise.all(files.map((f) => normalize(f, bucket)));
  const db = await createClient();
  const { data: me } = await db.rpc("my_context");
  const { data: org } = await db.from("organizations").select("id").single();
  if (!me || !org) throw new ImageError("Sua sessão terminou. Entre novamente.");
  const stored: Media[] = [];
  for (const [i, { data, info }] of images.entries()) {
    const path = `${org.id}/${me.user_id}/${crypto.randomUUID()}.webp`;
    const { error } = await db.storage.from(bucket).upload(path, data, { contentType: "image/webp", cacheControl: "300" });
    if (error) {
      await dropImages(bucket, stored.map((m) => m.path));
      throw new ImageError("Não conseguimos enviar a foto. Tente de novo.");
    }
    stored.push({ path, width: info.width, height: info.height, alt: alts[i]?.slice(0, 200) || null });
  }
  return stored;
}

export async function dropImages(bucket: Bucket, paths: string[]) {
  if (paths.length) await (await createClient()).storage.from(bucket).remove(paths);
}

export const filesFrom = (data: FormData, name: string) =>
  data.getAll(name).filter((f): f is File => f instanceof File && f.size > 0);
