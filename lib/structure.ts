import "server-only";
import { cache } from "react";
import type { PermissionKey, SessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type Company = { id: string; name: string; status: string };
export type Branch = { id: string; company_id: string; name: string; city: string | null; state: string | null; status: string };
export type Department = { id: string; company_id: string; branch_id: string | null; name: string; status: string };
export type Structure = { companies: Company[]; branches: Branch[]; departments: Department[] };

export const getStructure = cache(async (): Promise<Structure> => {
  const db = await createClient();
  const [c, b, d] = await Promise.all([
    db.from("companies").select("id, name, status").order("name"),
    db.from("branches").select("id, company_id, name, city, state, status").order("name"),
    db.from("departments").select("id, company_id, branch_id, name, status").order("name"),
  ]);
  if (c.error || b.error || d.error) throw new Error("Falha ao carregar a estrutura");
  return { companies: c.data, branches: b.data, departments: d.data };
});

/** A permissão vale para toda a organização? Decide só o que a tela oferece. */
export const orgWide = (me: SessionContext, key: PermissionKey) => me.permissions[key] === true;

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(iso));
