"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ui/form";
import { requireMember } from "@/lib/auth/session";
import { dropFiles, storeFiles, type Stored } from "@/lib/knowledge/files";
import type { Similar } from "@/lib/knowledge/types";
import { call, filled, type Result, text, toState } from "@/lib/social/call";
import { filesFrom, ImageError } from "@/lib/social/images";
import type { Person } from "@/lib/social/types";

const refresh = () => { revalidatePath("/duvidas", "layout"); revalidatePath("/conhecimento", "layout"); };
const area = (data: FormData) => { const [company, department] = text(data, "area").split("/"); return { p_about_company: company || null, p_about_department: department || null }; };

/** Guarda os anexos, grava e, se o banco recusar, apaga os anexos que ficariam sem dono. */
async function withFiles<T>(form: FormData, save: (files: Stored[]) => Promise<Result<T>>): Promise<Result<T>> {
  await requireMember();
  const files = filesFrom(form, "files");
  if (files.length > 4) return { error: "São até 4 anexos." };
  let stored: Stored[] = [];
  try {
    stored = await storeFiles(files, form.getAll("alts").map(String));
  } catch (e) {
    return { error: e instanceof ImageError ? e.message : "Não conseguimos enviar os anexos. Tente de novo." };
  }
  const r = await save(stored);
  if (r.error !== undefined) await dropFiles(stored);
  else refresh();
  return r;
}

// Dúvidas ------------------------------------------------------------------------

export async function saveQuestion(form: FormData): Promise<Result<string>> {
  const id = text(form, "id");
  const title = text(form, "title").trim(), problem = text(form, "problem").trim();
  if (title.length < 10) return { error: "Pergunta: escreva pelo menos 10 caracteres." };
  if (problem.length < 20) return { error: "O que acontece: conte um pouco mais, com pelo menos 20 caracteres." };
  const fields = {
    p_title: title, p_problem: problem, p_context: text(form, "context"), p_category: text(form, "category"), p_tags: filled(form, "tags"), p_audience: text(form, "audience"), ...area(form),
  };
  if (!id) return withFiles(form, (files) => call<string>("create_question", { ...fields, p_request: text(form, "request"), p_assignee: text(form, "assignee") || null, p_files: files }));
  const r = await call("edit_question", { p_id: id, ...fields });
  if (r.error !== undefined) return r;
  refresh();
  return { data: id };
}
export const similar = async (words: string) => call<Similar[]>("similar_knowledge", { p_text: words });
export async function findColleagues(query: string): Promise<Result<Person[]>> {
  const r = await call<{ people: Person[] }>("search_people", { p_query: query, p_limit: 6 });
  return r.error !== undefined ? r : { data: r.data.people };
}
export async function deleteQuestion(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("delete_question", { p_id: text(data, "id") });
  if (r.error !== undefined) return { error: r.error };
  refresh();
  redirect("/duvidas?ver=minhas");
}
export async function assignQuestion(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("assign_question", { p_id: text(data, "id"), p_user: text(data, "assignee") || null });
  refresh();
  return toState(r, "Responsável atualizado.");
}
export async function setStage(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("set_question_stage", { p_id: text(data, "id"), p_stage: text(data, "stage"), p_note: text(data, "note") });
  refresh();
  return toState(r, "Situação atualizada.");
}
export async function reopenQuestion(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("reopen_question", { p_id: text(data, "id"), p_reason: text(data, "reason") });
  refresh();
  return toState(r, "Dúvida reaberta.");
}

// Respostas ----------------------------------------------------------------------

export async function addAnswer(form: FormData): Promise<Result<string>> {
  const body = text(form, "body").trim();
  if (body.length < 2) return { error: "Escreva sua resposta." };
  return withFiles(form, (files) => call<string>("add_answer", {
    p_request: text(form, "request"), p_question: text(form, "question"), p_parent: text(form, "parent") || null, p_kind: text(form, "kind") || "solution", p_body: body, p_files: files,
  }));
}
export async function editAnswer(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("edit_answer", { p_id: text(data, "id"), p_body: text(data, "body") });
  refresh();
  return toState(r, "Resposta salva.");
}
export async function deleteAnswer(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("delete_answer", { p_id: text(data, "id") });
  refresh();
  return toState(r, "Resposta excluída.");
}
export const supportAnswer = async (id: string, support: boolean) => call("support_answer", { p_id: id, p_support: support });
export async function acceptAnswer(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("accept_answer", { p_question: text(data, "question"), p_answer: text(data, "answer"), p_publish: data.get("publish") === "on" });
  refresh();
  return toState(r, "Solução aceita.");
}

// Base de conhecimento -----------------------------------------------------------

export async function publishArticle(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("publish_article", { p_question: text(data, "question") });
  refresh();
  return toState(r, "Solução publicada na base.");
}
export async function saveArticle(_: FormState, data: FormData): Promise<FormState> {
  const id = text(data, "id") || null;
  const title = text(data, "title").trim(), problem = text(data, "problem").trim(), solution = text(data, "solution").trim();
  if (title.length < 10) return { error: "Título: escreva pelo menos 10 caracteres." };
  if (problem.length < 20) return { error: "Problema: escreva pelo menos 20 caracteres." };
  if (solution.length < 2) return { error: "Escreva a solução." };
  const r = await call<string>("save_article", {
    p_id: id, p_version: id ? Number(text(data, "version")) : null, p_title: title, p_problem: problem, p_solution: solution, p_category: text(data, "category"), p_tags: filled(data, "tags"),
    p_audience: text(data, "audience") || null, ...area(data), p_next_review: text(data, "next_review") || null, p_note: text(data, "note"),
  });
  if (r.error !== undefined) return { error: r.error };
  refresh();
  redirect(`/conhecimento/${r.data}`);
}
export async function setArticleState(_: FormState, data: FormData): Promise<FormState> {
  const r = await call("set_article_state", { p_id: text(data, "id"), p_state: text(data, "state"), p_note: text(data, "note") });
  refresh();
  return toState(r, "Artigo atualizado.");
}
