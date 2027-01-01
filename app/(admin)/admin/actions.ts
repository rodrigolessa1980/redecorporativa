"use server";

import { revalidatePath } from "next/cache";
import { z, type ZodType } from "zod";
import type { FormState } from "@/components/ui/form";
import { rpcMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { decodeText, parseRoster } from "@/lib/validation/csv";
import * as s from "@/lib/validation/schemas";

// A validação aqui serve à clareza das mensagens. Permissão, escopo e organização são decididos pelas RPCs.
async function call<T>(schema: ZodType<T>, data: FormData, fn: string, args: (v: T) => Record<string, unknown>, ok = "Alteração salva."): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args(parsed.data));
  if (error) return { error: rpcMessage(error) };
  revalidatePath("/", "layout");
  return { ok };
}

export const saveOrganization = async (_: FormState, d: FormData) =>
  call(s.organization, d, "admin_save_organization", (v) => ({ p_name: v.name, p_timezone: v.timezone }));

export const saveCompany = async (_: FormState, d: FormData) =>
  call(s.company, d, "admin_save_company", (v) => ({ p_id: v.id, p_name: v.name, p_status: v.status }));

export const saveBranch = async (_: FormState, d: FormData) =>
  call(s.branch, d, "admin_save_branch", (v) => ({
    p_id: v.id, p_company: v.company, p_name: v.name, p_city: v.city, p_state: v.state, p_status: v.status }));

export const saveDepartment = async (_: FormState, d: FormData) =>
  call(s.department, d, "admin_save_department", (v) => ({
    p_id: v.id, p_company: v.company, p_branch: v.branch, p_name: v.name, p_status: v.status }));

export const saveDomain = async (_: FormState, d: FormData) =>
  call(s.domain, d, "configure_domain", (v) => ({ p_domain: v.domain, p_company: v.company, p_status: v.status }));

export const saveRoster = async (_: FormState, d: FormData) =>
  call(s.roster, d, "admin_save_roster", (v) => ({
    p_id: v.id, p_company: v.company, p_branch: v.branch, p_department: v.department, p_email: v.email,
    p_registration: v.registration, p_full_name: v.full_name, p_job_title: v.job_title, p_hired_on: v.hired_on }));

export const setRosterStatus = async (_: FormState, d: FormData) =>
  call(s.rosterStatus, d, "admin_set_roster_status", (v) => ({ p_roster: v.roster, p_status: v.status, p_reason: v.reason }));

export const setMembership = async (_: FormState, d: FormData) =>
  call(s.membership, d, "admin_set_membership", (v) => ({ p_user: v.user, p_status: v.status, p_reason: v.reason }));

export const approveMembership = async (_: FormState, d: FormData) =>
  call(s.approval, d, "admin_approve_membership", (v) => ({
    p_user: v.user, p_company: v.company, p_branch: v.branch, p_department: v.department, p_registration: v.registration,
    p_full_name: v.full_name, p_job_title: v.job_title, p_reason: v.reason }));

export const assignRole = async (_: FormState, d: FormData) =>
  call(s.assignment, d, "assign_role", (v) => ({ p_user: v.user, p_role: v.role, p_company: v.company }));

export const revokeRole = async (_: FormState, d: FormData) =>
  call(z.object({ assignment: z.uuid() }), d, "revoke_role", (v) => ({ p_assignment: v.assignment }));

export const saveRole = async (_: FormState, d: FormData) =>
  call(s.role, d, "save_role", (v) => ({
    p_id: v.id, p_name: v.name, p_description: v.description, p_permissions: d.getAll("permissions").map(String) }));

export const publishTerms = async (_: FormState, d: FormData) =>
  call(s.terms, d, "publish_terms", (v) => ({ p_kind: v.kind, p_title: v.title, p_body: v.body }));

export async function importRoster(_: FormState, d: FormData): Promise<FormState> {
  const company = z.uuid().safeParse(d.get("company"));
  const file = d.get("file");
  if (!company.success) return { error: "Escolha a empresa." };
  if (!(file instanceof File) || file.size === 0) return { error: "Escolha o arquivo CSV." };
  if (file.size > 900_000) return { error: "O arquivo passa de 900 KB. Divida em partes." };
  const parsed = parseRoster(decodeText(await file.arrayBuffer()));
  if ("error" in parsed) return parsed;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_import_roster", { p_company: company.data, p_rows: parsed.rows });
  if (error) return { error: rpcMessage(error) };
  revalidatePath("/", "layout");
  return { ok: `Importação concluída: ${data.created} novos e ${data.updated} atualizados.` };
}
