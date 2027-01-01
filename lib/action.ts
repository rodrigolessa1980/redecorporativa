import "server-only";
import { revalidatePath } from "next/cache";
import type { ZodType } from "zod";
import type { FormState } from "@/components/ui/form";
import { rpcMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

// A validação aqui serve à clareza das mensagens. Permissão, escopo e organização são decididos pelas RPCs.
export async function call<T>(schema: ZodType<T>, data: FormData, fn: string, args: (v: T) => Record<string, unknown>, ok = "Alteração salva."): Promise<FormState> {
  const parsed = schema.safeParse(Object.fromEntries(data));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args(parsed.data));
  if (error) return { error: rpcMessage(error) };
  revalidatePath("/", "layout");
  return { ok };
}
