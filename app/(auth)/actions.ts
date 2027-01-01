"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ZodType } from "zod";
import type { FormState } from "@/components/ui/form";
import { type Access, stepFor } from "@/lib/auth/session";
import { authMessage, rpcMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import * as schemas from "@/lib/validation/schemas";

const PENDING_EMAIL = "flow-email";

function check<T>(schema: ZodType<T>, value: unknown): { data: T } | { error: string } {
  const result = schema.safeParse(value);
  return result.success ? { data: result.data } : { error: result.error.issues[0].message };
}

async function sendCode(email: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email });
  return error ? { error: authMessage(error) } : null;
}

export async function requestCode(_: FormState, data: FormData): Promise<FormState> {
  const parsed = check(schemas.email, data.get("email") ?? "");
  if ("error" in parsed) return parsed;
  const failed = await sendCode(parsed.data);
  if (failed) return failed;
  // O e-mail fica em cookie, não no endereço da página, para não vazar em histórico e logs.
  (await cookies()).set(PENDING_EMAIL, parsed.data, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 900, path: "/",
  });
  redirect("/validar");
}

export async function resendCode(): Promise<FormState> {
  const email = (await cookies()).get(PENDING_EMAIL)?.value;
  if (!email) redirect("/entrar");
  return (await sendCode(email)) ?? { ok: "Enviamos um novo código. O anterior deixou de valer." };
}

export async function verifyCode(_: FormState, data: FormData): Promise<FormState> {
  const store = await cookies();
  const email = store.get(PENDING_EMAIL)?.value;
  if (!email) redirect("/entrar");
  const parsed = check(schemas.otp, data.get("code") ?? "");
  if ("error" in parsed) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: parsed.data, type: "email" });
  if (error) return { error: authMessage(error) };
  const { data: access, error: failed } = await supabase.rpc("activate_membership");
  if (failed) return { error: rpcMessage(failed) };
  store.delete(PENDING_EMAIL);
  redirect(stepFor(access as Access));
}

export async function recheck(): Promise<FormState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("activate_membership");
  if (error) return { error: rpcMessage(error) };
  const step = stepFor(data as Access);
  if (step !== "/pendente") redirect(step);
  return { ok: "Ainda não há mudança na sua situação." };
}

export async function requestMembership(_: FormState, data: FormData): Promise<FormState> {
  const parsed = check(schemas.membershipRequest, Object.fromEntries(data));
  if ("error" in parsed) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_membership_request", {
    p_full_name: parsed.data.full_name, p_registration: parsed.data.registration,
  });
  return error ? { error: rpcMessage(error) } : { ok: "Dados enviados. Quem administra os acessos vai conferir seu vínculo." };
}

export async function acceptTerms(_: FormState, data: FormData): Promise<FormState> {
  const ids = data.getAll("terms").map(String);
  if (data.getAll("accept").length !== ids.length) return { error: "Marque que leu e aceita cada documento para continuar." };
  const supabase = await createClient();
  const { data: access, error } = await supabase.rpc("accept_terms", { p_terms: ids });
  if (error) return { error: rpcMessage(error) };
  redirect(stepFor(access as Access));
}

export async function completeProfile(state: FormState, data: FormData): Promise<FormState> {
  const result = await saveProfile(state, data);
  if (result?.error) return result;
  redirect("/inicio");
}

export async function saveProfile(_: FormState, data: FormData): Promise<FormState> {
  const parsed = check(schemas.profile, Object.fromEntries(data));
  if ("error" in parsed) return parsed;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_my_profile", {
    p_display_name: parsed.data.display_name, p_nickname: parsed.data.nickname, p_bio: parsed.data.bio,
  });
  return error ? { error: rpcMessage(error) } : { ok: "Perfil salvo." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/entrar");
}
