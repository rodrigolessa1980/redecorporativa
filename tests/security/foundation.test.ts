import { beforeAll, describe, expect, test } from "vitest";
import { activate, anon, type Db, id, resetData, signIn, sql, withMfa } from "../helpers/local";

// Tudo aqui usa sessões reais de colaboradores. Nenhuma asserção de acesso usa service role.
const A = {
  admin: "helena.prado@aurora.example", rh: "marina.lopes@aurora.example", bruno: "bruno.sales@aurora.example",
  caio: "caio.nunes@vertice.example", livia: "livia.ramos@vertice.example", rafael: "rafael.kim@nativa.example",
};
const code = (r: { error: { message: string } | null }) => r.error?.message ?? null;
const state = async (db: Db) => (await db.rpc("my_access_state")).data.state;
const TABLES = ["organizations", "companies", "branches", "departments", "allowed_domains", "employee_roster", "users",
  "profiles", "roles", "permissions", "role_permissions", "user_roles", "terms_versions", "terms_acceptances", "audit_logs"];

let admin: Db, rh: Db, caio: Db, boreal: Db;
let alimentos: string, logistica: string, borealCo: string;

beforeAll(async () => {
  await resetData();
  [admin, rh, caio, boreal] = await Promise.all([A.admin, A.rh, A.caio, "otavio.reis@boreal.example"].map(activate));
  await Promise.all([withMfa(admin), withMfa(rh), withMfa(boreal)]);
  alimentos = await id("public.companies", "name", "Aurora Alimentos");
  logistica = await id("public.companies", "name", "Vértice Logística");
  borealCo = await id("public.companies", "name", "Boreal Energia");
}, 60_000);

const userId = (email: string) => id("public.users", "email", email);
const roleId = (key: string) => id("public.roles", "key", key);

describe("AC01 e AC02 · cadastro por domínio", () => {
  test.each([
    ["domínio externo", "a@externo.example"],
    ["subdomínio não cadastrado", "a@rh.aurora.example"],
    ["sufixo semelhante", "a@falsoaurora.example"],
    ["domínio como prefixo", "a@aurora.example.evil.example"],
    ["domínio desativado", "a@nativa-antiga.example"],
    ["apelido com +", "marina.lopes+2@aurora.example"],
  ])("recusa %s", async (_n, email) => {
    expect(code(await anon().auth.signInWithOtp({ email }))).toContain("DOMAIN_NOT_ALLOWED");
    expect(await sql("select 1 from auth.users where email = $1", [email])).toHaveLength(0);
  });

  test("recusa também no cadastro por senha, sem passar pela tela", async () => {
    const r = await anon().auth.signUp({ email: "x@externo.example", password: "uma-senha-bem-longa" });
    expect(code(r)).toContain("DOMAIN_NOT_ALLOWED");
  });

  test("normaliza maiúsculas", async () => {
    expect(await state(await activate("Livia.Ramos@VERTICE.example".toLowerCase()))).toBe("active");
    const r = await sql("select private.email_domain(' Livia.Ramos@VERTICE.example ') d");
    expect(r[0].d).toBe("vertice.example");
  });
});

describe("AC03 · e-mail, vínculo e termos", () => {
  test("sem sessão não lê tabela nem executa função", async () => {
    for (const t of TABLES) expect((await anon().from(t).select("*")).error, t).not.toBeNull();
    expect((await anon().rpc("my_context")).error).not.toBeNull();
    expect((await anon().rpc("activate_membership")).error).not.toBeNull();
  });

  test("e-mail corporativo fora da lista oficial fica pendente e não lê nada", async () => {
    const db = await signIn("visitante@aurora.example");
    expect((await db.rpc("activate_membership")).data.state).toBe("pending");
    for (const t of TABLES) expect((await db.from(t).select("*")).data, t).toEqual([]);
    expect((await db.rpc("my_context")).data).toBeNull();
    expect(code(await db.rpc("accept_terms", { p_terms: [] }))).toBe("INVALID_STATE");
  });

  test("vínculo inativo na lista oficial não ativa", async () => {
    const db = await signIn("joana.dias@nativa.example");
    expect((await db.rpc("activate_membership")).data.state).toBe("pending");
  });

  test("sem aceitar os termos não lê nada; com aceite, lê", async () => {
    const db = await signIn(A.rafael);
    expect((await db.rpc("activate_membership")).data.state).toBe("terms");
    expect((await db.from("companies").select("*")).data).toEqual([]);
    expect(code(await db.rpc("accept_terms", { p_terms: [] }))).toBe("TERMS_CHANGED");
    const terms = (await db.rpc("my_pending_terms")).data as { id: string }[];
    await db.rpc("accept_terms", { p_terms: terms.map((t) => t.id) });
    expect((await db.from("companies").select("*")).data).toHaveLength(3);
  });

  test("sessão aberta por senha é negada, mesmo com a conta ativa", async () => {
    // Simula o pré-cadastro: a senha foi definida por outra pessoa, o dono confirmou por código.
    await sql(`update auth.users set encrypted_password = extensions.crypt('senha-do-invasor-1', extensions.gen_salt('bf'))
               where email = $1`, [A.caio]);
    const db = anon();
    expect((await db.auth.signInWithPassword({ email: A.caio, password: "senha-do-invasor-1" })).error).toBeNull();
    expect(await state(db)).toBe("unconfirmed");
    expect((await db.from("companies").select("*")).data).toEqual([]);
    expect(code(await db.rpc("activate_membership"))).toBe("NOT_AUTHENTICATED");
  });
});

describe("AC05 e AC06 · isolamento entre organizações", () => {
  test("cada organização só enxerga a si mesma", async () => {
    for (const t of ["companies", "branches", "departments", "allowed_domains", "employee_roster", "users", "user_roles",
      "terms_versions", "audit_logs"]) {
      const a = (await admin.from(t).select("org_id")).data!, b = (await boreal.from(t).select("org_id")).data!;
      expect(new Set(a.map((x) => x.org_id)).size, t).toBe(1);
      expect(a[0].org_id, t).not.toBe(b[0]?.org_id);
    }
  });

  test("IDs forjados de outra organização são recusados", async () => {
    const tereza = await id("public.employee_roster", "work_email", "tereza.melo@boreal.example");
    const otavio = await userId("otavio.reis@boreal.example");
    expect(code(await admin.rpc("admin_save_company", { p_id: borealCo, p_name: "Invadida", p_status: "active" }))).toBe("NOT_FOUND");
    expect((await admin.rpc("admin_save_branch", { p_id: null, p_company: borealCo, p_name: "X1", p_city: null, p_state: null, p_status: "active" })).error).not.toBeNull();
    expect(code(await admin.rpc("admin_set_roster_status", { p_roster: tereza, p_status: "inactive", p_reason: "teste forjado" }))).toBe("NOT_FOUND");
    expect(code(await admin.rpc("admin_set_membership", { p_user: otavio, p_status: "suspended", p_reason: "teste forjado" }))).toBe("NOT_FOUND");
    expect(code(await admin.rpc("assign_role", { p_user: otavio, p_role: await roleId("rh"), p_company: null }))).toBe("NOT_FOUND");
    expect(code(await admin.rpc("configure_domain", { p_domain: "boreal.example", p_company: null, p_status: "inactive" }))).toBe("DOMAIN_UNAVAILABLE");
  });

  test("empresas do mesmo grupo convivem na mesma organização", async () => {
    expect((await caio.from("companies").select("name")).data).toHaveLength(3);
  });
});

describe("AC07 e AC22 · sem escalonamento", () => {
  test("nenhuma tabela aceita escrita direta, nem de administrador", async () => {
    for (const t of TABLES) {
      expect((await admin.from(t).insert({})).error?.code, t).toBe("42501");
      expect((await admin.from(t).update({ org_id: borealCo }).eq("org_id", borealCo)).error, t).not.toBeNull();
      expect((await admin.from(t).delete().eq("org_id", borealCo)).error, t).not.toBeNull();
    }
  });

  test("colaborador não muda o próprio cargo nem administra", async () => {
    const roster = await id("public.employee_roster", "work_email", A.caio);
    await withMfa(caio);
    expect(code(await caio.rpc("admin_save_roster", { p_id: roster, p_company: logistica, p_branch: null, p_department: null,
      p_email: A.caio, p_registration: "2001", p_full_name: "Caio Nunes", p_job_title: "Diretor", p_hired_on: null }))).toBe("FORBIDDEN");
    expect(code(await caio.rpc("assign_role", { p_user: await userId(A.caio), p_role: await roleId("administrador"), p_company: null }))).toBe("FORBIDDEN");
    expect(code(await caio.rpc("admin_metrics"))).toBe("FORBIDDEN");
    expect((await caio.from("employee_roster").select("work_email")).data).toEqual([{ work_email: A.caio }]);
    expect((await caio.from("audit_logs").select("id")).data).toEqual([]);
    expect((await caio.from("users").select("email")).data).toEqual([{ email: A.caio }]);
  });

  test("funções internas não são chamáveis pela API", async () => {
    expect((await admin.rpc("bootstrap_organization")).error).not.toBeNull();
    expect((await admin.schema("private" as never).from("initial_grants").select("*")).error).not.toBeNull();
    const open = await sql(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public','private') and has_function_privilege('anon', p.oid, 'execute')`);
    expect(open).toEqual([]);
    const loose = await sql(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public','private') and (p.proconfig is null or not 'search_path=""' = any(p.proconfig))`);
    expect(loose).toEqual([]);
    const noRls = await sql(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('public','private') and c.relkind = 'r' and not relrowsecurity`);
    expect(noRls).toEqual([]);
  });

  test("RH limitado a uma empresa não alcança as outras nem quem tem mais poder", async () => {
    expect(code(await admin.rpc("assign_role", { p_user: await userId(A.rh), p_role: await roleId("rh"), p_company: alimentos }))).toBeNull();
    const seen = (await rh.from("employee_roster").select("company_id")).data!;
    expect(new Set(seen.map((r) => r.company_id))).toEqual(new Set([alimentos]));
    expect(code(await rh.rpc("admin_set_membership", { p_user: await userId(A.caio), p_status: "suspended", p_reason: "fora do escopo" }))).toBe("FORBIDDEN");
    expect(code(await rh.rpc("admin_set_membership", { p_user: await userId(A.admin), p_status: "suspended", p_reason: "acima do escopo" }))).toBe("FORBIDDEN");
    expect(code(await rh.rpc("assign_role", { p_user: await userId(A.caio), p_role: await roleId("rh"), p_company: null }))).toBe("FORBIDDEN");
    expect(code(await rh.rpc("admin_import_roster", { p_company: logistica, p_rows: [{ email: "z@vertice.example", name: "Zeca Dias" }] }))).toBe("FORBIDDEN");
  });

  test("papel personalizado não concede o que o autor não possui", async () => {
    const made = await admin.rpc("save_role", { p_id: null, p_name: "Gestão de Acesso", p_description: "", p_permissions: ["roles.assign", "roles.manage", "members.read"] });
    expect(code(made)).toBeNull();
    const bruno = await withMfa(await activate(A.bruno));
    await admin.rpc("assign_role", { p_user: await userId(A.bruno), p_role: made.data, p_company: null });
    expect(code(await bruno.rpc("save_role", { p_id: null, p_name: "Superpapel", p_description: "", p_permissions: ["members.manage"] }))).toBe("FORBIDDEN");
    expect(code(await bruno.rpc("assign_role", { p_user: await userId(A.caio), p_role: await roleId("administrador"), p_company: null }))).toBe("FORBIDDEN");
    expect(code(await bruno.rpc("save_role", { p_id: await roleId("rh"), p_name: "RH", p_description: "", p_permissions: [] }))).toBe("FORBIDDEN");
    expect(code(await admin.rpc("save_role", { p_id: await roleId("administrador"), p_name: "Adm", p_description: "", p_permissions: [] }))).toBe("NOT_FOUND");
  });

  test("RH não sequestra a concessão do primeiro administrador", async () => {
    await sql(`insert into public.employee_roster (org_id, company_id, work_email, full_name)
      select org_id, id, 'novo.admin@aurora.example', 'Novo Admin' from public.companies where id = $1`, [alimentos]);
    await sql(`insert into private.initial_grants select r.id, ro.id from public.employee_roster r, public.roles ro
      where r.work_email = 'novo.admin@aurora.example' and ro.key = 'administrador' and ro.org_id is null`);
    expect(code(await rh.rpc("admin_save_roster", { p_id: await id("public.employee_roster", "work_email", "novo.admin@aurora.example"),
      p_company: alimentos, p_branch: null, p_department: null, p_email: "comparsa@aurora.example", p_registration: null,
      p_full_name: "Novo Admin", p_job_title: null, p_hired_on: null }))).toBe("FORBIDDEN");
  });

  test("operação administrativa exige a segunda etapa", async () => {
    const semMfa = await signIn(A.admin);
    expect(code(await semMfa.rpc("admin_save_organization", { p_name: "Outro nome", p_timezone: "America/Sao_Paulo" }))).toBe("MFA_REQUIRED");
  });
});

describe("AC04 · suspensão e desligamento", () => {
  test("JWT emitido antes da suspensão deixa de funcionar na hora", async () => {
    const livia = await activate(A.livia);
    expect((await livia.from("companies").select("*")).data).toHaveLength(3);
    const uid = await userId(A.livia);
    expect(code(await admin.rpc("admin_set_membership", { p_user: uid, p_status: "suspended", p_reason: "x" }))).toBe("REASON_REQUIRED");
    expect(code(await admin.rpc("admin_set_membership", { p_user: uid, p_status: "suspended", p_reason: "Afastamento temporário" }))).toBeNull();
    expect((await livia.from("companies").select("*")).data).toEqual([]);
    expect(await state(livia)).toBe("suspended");
    expect((await livia.auth.refreshSession()).error).not.toBeNull();
    expect(await sql("select 1 from auth.sessions where user_id = $1", [uid])).toHaveLength(0);

    const again = await signIn(A.livia);
    expect((await again.rpc("activate_membership")).data.state).toBe("suspended");
    await admin.rpc("admin_set_membership", { p_user: uid, p_status: "active", p_reason: "Retorno do afastamento" });
    expect(await state(again)).toBe("active");
  });

  test("desligamento retira papéis e inativa o vínculo", async () => {
    const uid = await userId(A.bruno);
    expect(code(await admin.rpc("admin_set_membership", { p_user: uid, p_status: "terminated", p_reason: "Fim do contrato" }))).toBeNull();
    expect(await sql("select 1 from public.user_roles where user_id = $1", [uid])).toHaveLength(0);
    expect((await sql("select status from public.employee_roster where work_email = $1", [A.bruno]))[0].status).toBe("inactive");
  });

  test("trocar o e-mail da conta bloqueia até voltar a coincidir com o vínculo", async () => {
    await sql("update auth.users set email = 'outro@vertice.example' where email = $1", [A.caio]);
    expect(await state(caio)).toBe("blocked");
    await sql("update auth.users set email = $1 where email = 'outro@vertice.example'", [A.caio]);
    expect(await state(caio)).toBe("active");
  });

  test("desativar o domínio bloqueia quem já estava dentro", async () => {
    expect(await state(caio)).toBe("active");
    await admin.rpc("configure_domain", { p_domain: "vertice.example", p_company: logistica, p_status: "inactive" });
    expect(await state(caio)).toBe("blocked");
    await admin.rpc("configure_domain", { p_domain: "vertice.example", p_company: logistica, p_status: "active" });
    expect(await state(caio)).toBe("active");
  });

  test("a organização nunca fica sem administrador, nem com remoções simultâneas", async () => {
    expect(code(await admin.rpc("configure_domain", { p_domain: "aurora.example", p_company: alimentos, p_status: "inactive" }))).toBe("LAST_ADMIN");
    expect(code(await admin.rpc("admin_save_company", { p_id: alimentos, p_name: "Aurora Alimentos", p_status: "inactive" }))).toBe("LAST_ADMIN");
    expect(code(await admin.rpc("admin_set_membership", { p_user: await userId(A.admin), p_status: "terminated", p_reason: "autodesligamento" }))).toBe("SELF_CHANGE");

    const second = await withMfa(await signIn(A.rafael));
    await admin.rpc("assign_role", { p_user: await userId(A.rafael), p_role: await roleId("administrador"), p_company: null });
    const [h, r] = [await userId(A.admin), await userId(A.rafael)];
    const out = await Promise.all([
      admin.rpc("admin_set_membership", { p_user: r, p_status: "suspended", p_reason: "disputa simultânea" }),
      second.rpc("admin_set_membership", { p_user: h, p_status: "suspended", p_reason: "disputa simultânea" }),
    ]);
    expect(out.filter((x) => x.error === null)).toHaveLength(1);
    const left = await sql(`select email from public.users where id in ($1, $2) and status = 'active'`, [h, r]);
    expect(left).toHaveLength(1);
    await sql(`update public.users set status = 'active' where id in ($1, $2)`, [h, r]);
    admin = await withMfaAgain(A.admin);
  });
});

// A suspensão da disputa pode ter apagado a sessão do administrador: entra de novo com um novo fator.
async function withMfaAgain(email: string) {
  await sql("delete from auth.mfa_factors where user_id = $1", [await userId(email)]);
  return withMfa(await signIn(email));
}

describe("aprovação, importação, termos e auditoria", () => {
  test("aprovação documentada libera quem estava pendente", async () => {
    const db = await signIn("visitante@aurora.example");
    await db.rpc("submit_membership_request", { p_full_name: "Vitor Santana", p_registration: "1900" });
    const args = { p_user: await userId("visitante@aurora.example"), p_company: alimentos, p_branch: null, p_department: null,
      p_registration: "1900", p_full_name: "Vitor Santana", p_job_title: "Auxiliar" };
    expect(code(await admin.rpc("admin_approve_membership", { ...args, p_reason: "" }))).toBe("REASON_REQUIRED");
    expect(code(await admin.rpc("admin_approve_membership", { ...args, p_reason: "Vínculo conferido com o RH" }))).toBeNull();
    expect(await state(db)).toBe("terms");
  });

  test("importação é tudo ou nada, aponta a linha e pode ser repetida", async () => {
    const good = { email: "ana.luz@aurora.example", name: "Ana Luz", registration: "1500", branch: "Matriz", department: "Recursos Humanos" };
    const bad = await admin.rpc("admin_import_roster", { p_company: alimentos, p_rows: [good, { ...good, email: "b@aurora.example" }] });
    expect(bad.error?.message).toBe("IMPORT_ROW");
    expect(JSON.parse(bad.error!.details!)).toEqual({ line: 2, code: "DUPLICATE" });
    expect(await sql("select 1 from public.employee_roster where work_email = $1", [good.email])).toHaveLength(0);
    expect((await admin.rpc("admin_import_roster", { p_company: alimentos, p_rows: [good] })).data).toEqual({ created: 1, updated: 0 });
    expect((await admin.rpc("admin_import_roster", { p_company: alimentos, p_rows: [good] })).data).toEqual({ created: 0, updated: 1 });
  });

  test("recusa provedores públicos e domínios inválidos", async () => {
    for (const [d, c] of [["gmail.com", "PUBLIC_DOMAIN"], ["sem-ponto", "INVALID_DOMAIN"], ["*.aurora.example", "INVALID_DOMAIN"]])
      expect(code(await admin.rpc("configure_domain", { p_domain: d, p_company: null, p_status: "active" }))).toBe(c);
  });

  test("auditoria registra ator e motivo e não pode ser alterada", async () => {
    const { data } = await admin.from("audit_logs").select("actor_label, details").eq("action", "member.suspended").limit(1);
    expect(data![0].actor_label).toContain("@");
    expect(data![0].details.reason).toBeTruthy();
    await expect(sql("delete from public.audit_logs")).rejects.toThrow("AUDIT_IMMUTABLE");
    await expect(sql("update public.audit_logs set action = 'x'")).rejects.toThrow("AUDIT_IMMUTABLE");
  });

  test("nova versão dos termos volta a ser exigida", async () => {
    expect(await state(caio)).toBe("active");
    await admin.rpc("publish_terms", { p_kind: "privacy_policy", p_title: "Política de privacidade", p_body: "Segunda versão da minuta, para teste." });
    expect(await state(caio)).toBe("terms");
    expect((await caio.from("companies").select("*")).data).toEqual([]);
  });
});
