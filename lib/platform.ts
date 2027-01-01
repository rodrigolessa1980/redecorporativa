import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Client = {
  id: string; name: string; status: "active" | "inactive"; created_at: string; companies: number; roster: number; accounts: number;
  domains: string[]; admin: { name: string; email: string; pending: boolean } | null;
};
export type Clients = { active: number; suspended: number; waiting: number; clients: Client[] };
export type ClientDetail = Client & {
  history: { id: number; actor_email: string; action: string; target_label: string | null; details: { reason?: string; from?: string }; created_at: string }[];
};
export type Owner = { id: string; email: string; name: string; status: string; me: boolean };
export type StandardTerms = { kind: "terms_of_use" | "privacy_policy"; body: string; reviewed_at: string | null };

export async function platform<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const db = await createClient();
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`Falha em ${fn}: ${error.code}`);
  return data as T;
}
