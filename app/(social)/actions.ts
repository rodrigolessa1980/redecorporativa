"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ui/form";
import { requireMember } from "@/lib/auth/session";
import { rpcMessage } from "@/lib/errors";
import { feedPage } from "@/lib/social/data";
import { dropImages, filesFrom, ImageError, storeImages } from "@/lib/social/images";
import type { Attendance, Audience, Comment, Cursor, FeedPage, FeedQuery, Media, Post, Reaction } from "@/lib/social/types";
import { createClient } from "@/lib/supabase/server";

export type Result<T = true> = { data: T; error?: undefined } | { error: string; data?: undefined };

async function call<T = true>(name: string, args: Record<string, unknown>): Promise<Result<T>> {
  await requireMember();
  const db = await createClient();
  const { data, error } = await db.rpc(name, args);
  return error ? { error: rpcMessage(error) } : { data: (data ?? true) as T };
}
const text = (data: FormData, name: string) => String(data.get(name) ?? "");
const filled = (data: FormData, name: string) => data.getAll(name).map((v) => String(v).trim()).filter(Boolean);
const toState = (r: Result<unknown>, ok: string): FormState => (r.error ? { error: r.error } : { ok });

// Publicações ------------------------------------------------------------------

export async function loadFeed(query: FeedQuery, cursor: Cursor): Promise<Result<FeedPage>> {
  await requireMember();
  try {
    return { data: await feedPage(query, cursor) };
  } catch {
    return { error: "Não conseguimos carregar mais publicações. Tente de novo." };
  }
}

export async function createPost(form: FormData): Promise<Result<Post>> {
  await requireMember();
  const files = filesFrom(form, "photos");
  if (files.length > 4) return { error: "Escolha até 4 fotos." };
  let media: Media[] = [];
  try {
    media = await storeImages("posts", files, form.getAll("alts").map(String));
  } catch (e) {
    return { error: e instanceof ImageError ? e.message : "Não conseguimos enviar as fotos. Tente de novo." };
  }
  const created = await call<string>("create_post", {
    p_request: text(form, "request"), p_space: text(form, "space"), p_kind: text(form, "kind") || "post", p_body: text(form, "body"),
    p_audience: text(form, "audience") || "organization", p_community: text(form, "community") || null, p_media: media, p_shared: text(form, "shared") || null,
  });
  if (created.error !== undefined) {
    await dropImages("posts", media.map((m) => m.path));
    return created;
  }
  return call<Post>("get_post", { p_id: created.data });
}

export async function editPost(id: string, body: string, audience: Audience): Promise<Result<Post>> {
  const saved = await call("edit_post", { p_id: id, p_body: body, p_audience: audience });
  return saved.error !== undefined ? saved : call<Post>("get_post", { p_id: id });
}
export const setPostStatus = async (id: string, status: "published" | "hidden" | "deleted") => call("set_post_status", { p_id: id, p_status: status });
export const react = async (id: string, kind: Reaction | null) => call("react", { p_post: id, p_kind: kind });
export const savePost = async (id: string, save: boolean) => call("save_post", { p_post: id, p_save: save });

export const loadComments = async (post: string) => call<Comment[]>("post_comments", { p_post: post });
export const addComment = async (post: string, parent: string | null, body: string) =>
  call<Comment>("add_comment", { p_post: post, p_parent: parent, p_body: body });
export const loadEventComments = async (event: string) => call<Comment[]>("event_comments", { p_event: event });
export const addEventComment = async (event: string, parent: string | null, body: string) =>
  call<Comment>("add_event_comment", { p_event: event, p_parent: parent, p_body: body });
export const deleteComment = async (id: string) => call("delete_comment", { p_id: id });
export const likeComment = async (id: string, like: boolean) => call("like_comment", { p_id: id, p_like: like });

export async function reportContent(_: FormState, data: FormData): Promise<FormState> {
  return toState(await call("report_content", {
    p_type: text(data, "type"), p_id: text(data, "id"), p_reason: text(data, "reason"), p_details: text(data, "details"),
  }), "Denúncia enviada. Só quem faz a moderação pode ver.");
}

// Pessoas ------------------------------------------------------------------------

export async function followUser(id: string, follow: boolean): Promise<Result> {
  const r = await call("follow_user", { p_user: id, p_follow: follow });
  revalidatePath("/", "layout");
  return r;
}
export async function blockUser(id: string, block: boolean): Promise<Result> {
  const r = await call("block_user", { p_user: id, p_block: block });
  revalidatePath("/", "layout");
  return r;
}

export async function saveProfessional(_: FormState, data: FormData): Promise<FormState> {
  const column = (name: string) => data.getAll(name).map((v) => String(v).trim());
  const [kinds, titles, places, years] = [column("item_kind"), column("item_title"), column("item_place"), column("item_year")];
  const items = kinds.map((kind, i) => ({ kind, title: titles[i], place: places[i], year: years[i] ? Number(years[i]) : null })).filter((i) => i.title);
  if (items.some((i) => i.year !== null && !(Number.isInteger(i.year) && i.year >= 1950 && i.year <= 2100))) return { error: "Confira os anos: use quatro números, como 2021." };
  const r = await call("save_my_professional", {
    p_skills: filled(data, "skills"), p_items: items, p_can_help: data.get("can_help") === "on", p_help_topics: text(data, "help_topics"), p_visibility: text(data, "visibility"),
  });
  revalidatePath("/", "layout");
  return toState(r, "Vida profissional salva.");
}

export async function savePersonal(_: FormState, data: FormData): Promise<FormState> {
  const interests = Object.fromEntries(["sport", "hobby", "game", "music", "travel", "other"].map((k) => [k, filled(data, `interest_${k}`)]));
  const r = await call("save_my_personal", { p_interests: interests, p_visibility: text(data, "visibility") });
  revalidatePath("/", "layout");
  return toState(r, "Vida pessoal salva.");
}

export async function savePrivacy(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("save_my_privacy", {
    p_professional: text(data, "professional"), p_personal: text(data, "personal"), p_show_email: data.get("show_email") === "on",
  });
  revalidatePath("/", "layout");
  return toState(r, "Privacidade salva.");
}

async function replaceImage(bucket: "avatars" | "communities", data: FormData, rpc: string, args: Record<string, unknown>): Promise<Result> {
  await requireMember();
  const [file] = filesFrom(data, "photo");
  let path: string | null = null;
  try {
    if (file) path = (await storeImages(bucket, [file]))[0].path;
  } catch (e) {
    return { error: e instanceof ImageError ? e.message : "Não conseguimos enviar a foto. Tente de novo." };
  }
  const r = await call<string | true>(rpc, { ...args, p_path: path });
  if (r.error !== undefined) {
    if (path) await dropImages(bucket, [path]);
    return r;
  }
  if (typeof r.data === "string") await dropImages(bucket, [r.data]);
  revalidatePath("/", "layout");
  return { data: true };
}
/** Sem arquivo no formulário, retira a foto atual. */
export const setAvatar = async (data: FormData) => replaceImage("avatars", data, "set_my_avatar", {});
export const setCover = async (data: FormData) => replaceImage("communities", data, "set_community_cover", { p_community: text(data, "community") });

// Comunidades --------------------------------------------------------------------

export async function saveCommunity(_: FormState, data: FormData): Promise<FormState> {
  const id = text(data, "id") || null;
  const name = text(data, "name").trim(), description = text(data, "description").trim();
  if (name.length < 3) return { error: "Nome: preencha com pelo menos 3 caracteres." };
  if (description.length < 10) return { error: "Descrição: preencha com pelo menos 10 caracteres." };
  const r = await call<string>("save_community", {
    p_id: id, p_name: name, p_description: description, p_rules: text(data, "rules"), p_category: text(data, "category"), p_members_only: data.get("members_only") === "on",
  });
  if (r.error !== undefined) return { error: r.error };
  revalidatePath("/comunidades", "layout");
  if (!id) redirect(`/comunidades/${r.data}`);
  return { ok: "Comunidade salva." };
}
export async function joinCommunity(id: string, join: boolean): Promise<Result> {
  const r = await call(join ? "join_community" : "leave_community", { p_community: id });
  revalidatePath("/", "layout");
  return r;
}
export async function setCommunityRole(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("set_community_role", { p_community: text(data, "community"), p_user: text(data, "user"), p_role: text(data, "role") });
  revalidatePath("/comunidades", "layout");
  return toState(r, "Responsáveis atualizados.");
}
export async function archiveCommunity(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("archive_community", { p_community: text(data, "community") });
  if (r.error !== undefined) return { error: r.error };
  revalidatePath("/", "layout");
  redirect("/comunidades");
}

// Eventos ------------------------------------------------------------------------

export async function saveEvent(_: FormState, data: FormData): Promise<FormState> {
  await requireMember();
  const id = text(data, "id") || null, publish = data.get("intent") === "publish";
  const title = text(data, "title").trim(), description = text(data, "description").trim(), location = text(data, "location").trim();
  if (title.length < 3) return { error: "Título: preencha com pelo menos 3 caracteres." };
  if (!text(data, "date") || !text(data, "start") || !text(data, "end")) return { error: "Preencha a data, o início e o término." };
  if (text(data, "start") === text(data, "end")) return { error: "O término precisa ser diferente do início." };
  if (location.length < 2) return { error: "Local: diga onde vai ser, ou cole o endereço da reunião." };
  if (description.length < 10) return { error: "Descrição: preencha com pelo menos 10 caracteres." };
  const limit = text(data, "capacity").trim();
  if (limit && !(/^\d{1,5}$/.test(limit) && Number(limit) >= 1 && Number(limit) <= 10000)) return { error: "Vagas: use um número de 1 a 10.000, ou deixe em branco para não limitar." };
  const [audience, community = null] = text(data, "audience").split(":");
  const [file] = filesFrom(data, "photo");
  let fresh: string | null = null;
  try {
    if (file) fresh = (await storeImages("events", [file]))[0].path;
  } catch (e) {
    return { error: e instanceof ImageError ? e.message : "Não conseguimos enviar a foto. Tente de novo." };
  }
  const r = await call<{ id: string; unused: string | null }>("save_event", {
    p_id: id, p_request: text(data, "request"), p_title: title, p_description: description, p_category: text(data, "category"),
    p_date: text(data, "date"), p_start: text(data, "start"), p_end: text(data, "end"), p_timezone: text(data, "timezone"), p_location: location,
    p_capacity: limit ? Number(limit) : null, p_rules: text(data, "rules"), p_audience: audience, p_community: community,
    p_official: data.get("official") === "on", p_cover: fresh ?? (text(data, "cover") || null), p_publish: publish,
  });
  if (r.error !== undefined) {
    if (fresh) await dropImages("events", [fresh]);
    return { error: r.error };
  }
  if (r.data.unused) await dropImages("events", [r.data.unused]);
  revalidatePath("/", "layout");
  redirect(`/eventos/${r.data.id}`);
}
export async function rsvpEvent(id: string, status: Exclude<Attendance, "waitlist">): Promise<Result<Attendance>> {
  const r = await call<Attendance>("rsvp_event", { p_event: id, p_status: status });
  revalidatePath("/", "layout");
  return r;
}
export async function cancelEvent(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("cancel_event", { p_event: text(data, "event"), p_reason: text(data, "reason") });
  revalidatePath("/", "layout");
  return toState(r, "Evento cancelado.");
}
export async function deleteEventDraft(_: FormState, data: FormData): Promise<FormState> {
  const r = await call<string | true>("delete_event_draft", { p_event: text(data, "event") });
  if (r.error !== undefined) return { error: r.error };
  if (typeof r.data === "string") await dropImages("events", [r.data]);
  revalidatePath("/eventos", "layout");
  redirect("/eventos?ver=meus");
}

// Moderação ----------------------------------------------------------------------

export async function decideReport(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("decide_report", { p_id: text(data, "id"), p_remove: text(data, "decision") === "remove", p_justification: text(data, "justification") });
  revalidatePath("/admin/denuncias");
  return toState(r, "Decisão registrada.");
}
