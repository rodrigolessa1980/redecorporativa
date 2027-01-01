"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/ui/form";
import { requireAccount } from "@/lib/auth/session";
import { authMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { otp } from "@/lib/validation/schemas";

export type Enrollment = { factorId: string; qr: string; secret: string } | { error: string };

export async function startEnrollment(): Promise<Enrollment> {
  await requireAccount();
  const supabase = await createClient();
  // Remove tentativas que ficaram pela metade, para não esbarrar no nome repetido.
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Aplicativo autenticador", issuer: "FLOW Connect" });
  if (error) return { error: authMessage(error) };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyFactor(_: FormState, data: FormData): Promise<FormState> {
  await requireAccount();
  const code = otp.safeParse(data.get("code") ?? "");
  if (!code.success) return { error: code.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: String(data.get("factor")), code: code.data });
  if (error) return { error: authMessage(error) };
  revalidatePath("/", "layout");
  return { ok: "Segunda etapa confirmada." };
}

export async function signOutEverywhere() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "global" });
  redirect("/entrar");
}
