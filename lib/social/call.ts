import "server-only";
import type { FormState } from "@/components/ui/form";
import { requireMember } from "@/lib/auth/session";
import { rpcMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export type Result<T = true> = { data: T; error?: undefined } | { error: string; data?: undefined };

/** Escrita por RPC, com a sessão da pessoa. Toda Server Action passa por aqui. */
export async function call<T = true>(name: string, args: Record<string, unknown>): Promise<Result<T>> {
  await requireMember();
  const db = await createClient();
  const { data, error } = await db.rpc(name, args);
  return error ? { error: rpcMessage(error) } : { data: (data ?? true) as T };
}
export const text = (data: FormData, name: string) => String(data.get(name) ?? "");
export const filled = (data: FormData, name: string) => data.getAll(name).map((v) => String(v).trim()).filter(Boolean);
export const toState = (r: Result<unknown>, ok: string): FormState => (r.error ? { error: r.error } : { ok });
