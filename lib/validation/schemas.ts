import { z } from "zod";

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label}: preencha com pelo menos ${min} caracteres.`).max(max, `${label}: use até ${max} caracteres.`);
const optional = (max: number, label: string) => z.string().trim().max(max, `${label}: use até ${max} caracteres.`).default("");
const optionalId = z.union([z.literal(""), z.uuid()]).default("").transform((v) => v || null);
const status = z.enum(["active", "inactive"]);
const reason = text(5, 500, "Motivo");

export const email = z.string().trim().toLowerCase().pipe(z.email("Digite um e-mail válido, como nome@empresa.com.br.").max(254));
export const otp = z.string().transform((v) => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/, "O código tem 6 números."));

export const membershipRequest = z.object({ full_name: text(2, 160, "Nome"), registration: optional(40, "Matrícula") });
export const profile = z.object({
  display_name: text(2, 80, "Nome"), nickname: optional(40, "Apelido"), bio: optional(280, "Sobre você"),
});

export const organization = z.object({ name: text(2, 120, "Nome"), timezone: text(3, 60, "Fuso horário") });
export const company = z.object({ id: optionalId, name: text(2, 120, "Nome"), status });
export const branch = z.object({
  id: optionalId, company: z.uuid("Escolha a empresa."), name: text(2, 120, "Nome"), city: optional(120, "Cidade"),
  state: z.union([z.literal(""), z.string().trim().regex(/^[A-Za-z]{2}$/, "UF: use duas letras.")]).default(""), status,
});
export const department = z.object({
  id: optionalId, company: z.uuid("Escolha a empresa."), branch: optionalId, name: text(2, 120, "Nome"), status,
});
export const domain = z.object({ domain: text(3, 253, "Domínio").toLowerCase(), company: optionalId, status });
export const roster = z.object({
  id: optionalId, company: z.uuid("Escolha a empresa."), branch: optionalId, department: optionalId, email,
  registration: optional(40, "Matrícula"), full_name: text(2, 160, "Nome"), job_title: optional(120, "Cargo"),
  hired_on: z.union([z.literal(""), z.iso.date("Data de admissão inválida.")]).default("").transform((v) => v || null),
});
export const rosterStatus = z.object({ roster: z.uuid(), status, reason });
export const membership = z.object({ user: z.uuid(), status: z.enum(["active", "suspended", "terminated"]), reason });
export const approval = z.object({
  user: z.uuid(), company: z.uuid("Escolha a empresa."), branch: optionalId, department: optionalId,
  registration: optional(40, "Matrícula"), full_name: text(2, 160, "Nome"), job_title: optional(120, "Cargo"), reason,
});
export const assignment = z.object({ user: z.uuid("Escolha a pessoa."), role: z.uuid("Escolha o papel."), company: optionalId });
export const role = z.object({ id: optionalId, name: text(2, 60, "Nome"), description: optional(240, "Descrição") });
const clientDomain = text(3, 253, "Domínio").toLowerCase().transform((v) => v.replace(/^@/, ""));
export const client = z.object({
  name: text(2, 120, "Nome do cliente"), company: z.union([z.literal(""), text(2, 120, "Primeira empresa")]).default(""),
  domain: clientDomain, admin_name: text(2, 160, "Nome do administrador"), admin_email: email,
});
export const firstAccess = client.pick({ domain: true, admin_name: true, admin_email: true }).extend({ id: z.uuid() });
export const clientName = z.object({ id: z.uuid(), name: text(2, 120, "Nome") });
export const clientStatus = z.object({ id: z.uuid(), status, reason });
export const owner = z.object({ email, name: text(2, 160, "Nome"), status });
export const standardTerms = z.object({ kind: z.enum(["terms_of_use", "privacy_policy"]), body: text(20, 60000, "Texto") });
export const terms = z.object({
  kind: z.enum(["terms_of_use", "privacy_policy"]), title: text(3, 160, "Título"), body: text(20, 60000, "Texto"),
});
