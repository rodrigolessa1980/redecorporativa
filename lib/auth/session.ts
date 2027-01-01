import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type AccessState =
  | "none" | "unconfirmed" | "unregistered" | "pending" | "suspended" | "terminated" | "blocked" | "terms" | "active";

export type Access = {
  state: AccessState; email?: string; profile_completed?: boolean; request_sent?: boolean;
  /** Dono da plataforma: administra clientes, sem ser membro de nenhum por isso. */
  platform?: boolean; aal?: "aal1" | "aal2";
};

export type PermissionKey =
  | "org.manage" | "structure.manage" | "domains.manage" | "members.read" | "members.manage"
  | "roles.assign" | "roles.manage" | "terms.manage" | "metrics.read" | "audit.read" | "content.moderate";

export type SessionContext = {
  user_id: string; email: string; organization: string; full_name: string; display_name: string;
  nickname: string | null; bio: string | null; job_title: string | null; registration_number: string | null;
  hired_on: string | null; company: string; branch: string | null; department: string | null;
  aal: "aal1" | "aal2"; roles: { name: string; company: string | null }[];
  /** Permissão → true quando vale para toda a organização, false quando vale só para algumas empresas. */
  permissions: Partial<Record<PermissionKey, boolean>>;
};

export const getAccess = cache(async (): Promise<Access> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_access_state");
  // Falha de comunicação nunca libera acesso.
  if (error) return { state: "none" };
  return data as Access;
});

/** Endereço da etapa em que a pessoa está. */
export function stepFor(access: Access): string {
  switch (access.state) {
    case "none":
    case "unconfirmed":
      return "/entrar";
    case "terms":
      return "/cadastro/termos";
    case "active":
      return access.profile_completed ? "/inicio" : "/cadastro/perfil";
    default:
      return access.platform ? "/plataforma" : "/pendente";
  }
}

/** Garante que a pessoa está na etapa certa do cadastro. */
export async function requireStep(path: string): Promise<Access> {
  const access = await getAccess();
  const expected = stepFor(access);
  if (expected !== path) redirect(expected);
  return access;
}

export const requireMember = cache(async (): Promise<SessionContext> => {
  const access = await getAccess();
  const step = stepFor(access);
  if (step !== "/inicio") redirect(step);
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_context");
  if (!data) redirect("/entrar");
  return data as SessionContext;
});

/** Área da plataforma. Toda ela exige a segunda etapa; o banco confere de novo em cada função. */
export const requirePlatform = cache(async (): Promise<Access> => {
  const access = await getAccess();
  if (!access.platform) redirect(stepFor(access));
  if (access.aal !== "aal2") redirect("/plataforma/verificar");
  return access;
});

/** Quem pode configurar a segunda etapa: colaborador ativo ou dono da plataforma. */
export async function requireAccount(): Promise<void> {
  if (!(await getAccess()).platform) await requireMember();
}

export async function requirePermission(...keys: PermissionKey[]): Promise<SessionContext> {
  const context = await requireMember();
  if (!keys.some((key) => key in context.permissions)) redirect("/inicio");
  return context;
}
