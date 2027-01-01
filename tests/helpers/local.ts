import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { Client } from "pg";

// Os testes só rodam contra o Supabase local: a limpeza apaga todos os dados.
export const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
export const DB_URL = process.env.TEST_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const MAIL_URL = "http://127.0.0.1:54324";

for (const url of [API_URL, DB_URL]) {
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("Os testes só podem usar o Supabase local.");
  }
}

export async function sql<T = Record<string, unknown>>(query: string, params: unknown[] = []): Promise<T[]> {
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  try {
    return (await db.query(query, params)).rows as T[];
  } finally {
    await db.end();
  }
}

export async function resetData() {
  await sql(`begin;
    set local session_replication_role = replica;
    delete from auth.users;
    delete from auth.sessions; delete from auth.identities; delete from auth.mfa_factors;
    delete from auth.refresh_tokens; delete from auth.mfa_challenges; delete from auth.mfa_amr_claims;
    delete from auth.one_time_tokens;
    delete from private.initial_grants; delete from private.action_log; delete from storage.objects;
    delete from public.workflow_history; delete from public.article_versions; delete from public.knowledge_articles; delete from public.question_files;
    delete from public.question_revisions; delete from public.answer_supports; delete from public.answers; delete from public.questions;
    delete from public.event_participants; delete from public.events;
    delete from public.reports; delete from public.saved_posts; delete from public.comment_reactions; delete from public.reactions;
    delete from public.comments; delete from public.post_media; delete from public.post_revisions; delete from public.posts;
    delete from public.community_members; delete from public.communities; delete from public.blocks; delete from public.follows;
    delete from public.privacy_settings; delete from public.profile_items; delete from public.user_interests;
    delete from public.user_skills; delete from public.interests; delete from public.skills;
    delete from public.role_permissions where role_id in (select id from public.roles where org_id is not null);
    delete from public.roles where org_id is not null;
    delete from public.audit_logs; delete from public.terms_acceptances; delete from public.terms_versions;
    delete from public.user_roles; delete from public.profiles; delete from public.users;
    delete from public.employee_roster; delete from public.allowed_domains; delete from public.departments;
    delete from public.branches; delete from public.companies; delete from public.organizations;
    commit;`);
  await sql(readFileSync("supabase/seed.sql", "utf8"));
  await fetch(`${MAIL_URL}/api/v1/messages`, { method: "DELETE" });
}

export const anon = () => createClient(API_URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
export type Db = ReturnType<typeof anon>;

export async function readCode(email: string): Promise<string> {
  for (let i = 0; i < 50; i++) {
    const found = await (await fetch(`${MAIL_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    if (found.messages?.length) {
      const mail = await (await fetch(`${MAIL_URL}/api/v1/message/${found.messages[0].ID}`)).json();
      const code = /\b(\d{6})\b/.exec(mail.Text)?.[1];
      await fetch(`${MAIL_URL}/api/v1/messages`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ IDs: found.messages.map((m: { ID: string }) => m.ID) }),
      });
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Nenhum código chegou para ${email}`);
}

/** Entra como um colaborador de verdade, com o código recebido por e-mail. */
export async function signIn(email: string): Promise<Db> {
  const db = anon();
  let sent = await db.auth.signInWithOtp({ email });
  // O Auth impõe 1 segundo entre dois códigos para o mesmo e-mail.
  if (sent.error?.code === "over_email_send_rate_limit") {
    await new Promise((r) => setTimeout(r, 1100));
    sent = await db.auth.signInWithOtp({ email });
  }
  if (sent.error) throw sent.error;
  const { error } = await db.auth.verifyOtp({ email, token: await readCode(email), type: "email" });
  if (error) throw error;
  return db;
}

export async function activate(email: string): Promise<Db> {
  const db = await signIn(email);
  await db.rpc("activate_membership");
  const { data } = await db.rpc("my_pending_terms");
  const { error } = await db.rpc("accept_terms", { p_terms: (data ?? []).map((t: { id: string }) => t.id) });
  if (error) throw error;
  return db;
}

export function totp(secret: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "")].map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30000)));
  const mac = createHmac("sha1", key).update(counter).digest();
  const offset = mac[19] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export async function withMfa(db: Db): Promise<Db> {
  const { data, error } = await db.auth.mfa.enroll({ factorType: "totp" });
  if (error) throw error;
  const res = await db.auth.mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) });
  if (res.error) throw res.error;
  return db;
}

export const id = async (table: string, column: string, value: string): Promise<string> =>
  (await sql<{ id: string }>(`select id from ${table} where ${column} = $1`, [value]))[0].id;
