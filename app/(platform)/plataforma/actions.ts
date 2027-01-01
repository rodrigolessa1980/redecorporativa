"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ui/form";
import { call } from "@/lib/action";
import { rpcMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import * as s from "@/lib/validation/schemas";

/** Quem cadastra a própria empresa e se indica como administrador já fica ligado a ela, sem entrar de novo. */
async function linkSelf(email: string) {
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  if (data?.claims.email === email) await db.rpc("activate_membership");
}

export async function createClientOrg(_: FormState, d: FormData): Promise<FormState> {
  const parsed = s.client.safeParse(Object.fromEntries(d));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const v = parsed.data;
  const db = await createClient();
  const { data, error } = await db.rpc("platform_create_client", {
    p_name: v.name, p_company: v.company, p_domain: v.domain, p_admin_name: v.admin_name, p_admin_email: v.admin_email });
  if (error) return { error: rpcMessage(error) };
  await linkSelf(v.admin_email);
  revalidatePath("/", "layout");
  redirect(`/plataforma/clientes/${data}`);
}

export async function fixFirstAccess(_: FormState, d: FormData): Promise<FormState> {
  const done = await call(s.firstAccess, d, "platform_fix_first_access", (v) => ({
    p_id: v.id, p_domain: v.domain, p_admin_name: v.admin_name, p_admin_email: v.admin_email }));
  if (done?.ok) await linkSelf(String(d.get("admin_email")).trim().toLowerCase());
  return done;
}

export const renameClient = async (_: FormState, d: FormData) =>
  call(s.clientName, d, "platform_rename_client", (v) => ({ p_id: v.id, p_name: v.name }));

export const setClientStatus = async (_: FormState, d: FormData) =>
  call(s.clientStatus, d, "platform_set_client_status", (v) => ({ p_id: v.id, p_status: v.status, p_reason: v.reason }));

export const saveOwner = async (_: FormState, d: FormData) =>
  call(s.owner, d, "platform_save_admin", (v) => ({ p_email: v.email, p_name: v.name, p_status: v.status }));

export const saveStandardTerms = async (_: FormState, d: FormData) =>
  call(s.standardTerms, d, "platform_save_terms", (v) => ({ p_kind: v.kind, p_body: v.body }), "Texto salvo. Vale para os próximos clientes.");
