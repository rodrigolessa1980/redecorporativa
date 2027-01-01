import { beforeAll, describe, expect, test } from "vitest";
import { activate, anon, type Db, id, resetData, signIn, sql, withMfa } from "../helpers/local";

const OWNER = "lia.fontes@plataforma.example";
const code = (r: { error: { message: string } | null }) => r.error?.message ?? null;
const state = async (db: Db) => (await db.rpc("my_access_state")).data;
const NEW = { p_name: "Café São João", p_company: "", p_domain: "cafe.example", p_admin_name: "Rita Alves", p_admin_email: "Rita@cafe.example" };
const READS: [string, object][] = [["platform_clients", {}], ["platform_client", { p_id: crypto.randomUUID() }], ["platform_team", {}], ["platform_terms", {}]];
const WRITES: [string, object][] = [
  ["platform_create_client", NEW],
  ["platform_rename_client", { p_id: crypto.randomUUID(), p_name: "Outro" }],
  ["platform_set_client_status", { p_id: crypto.randomUUID(), p_status: "inactive", p_reason: "sem permissão" }],
  ["platform_fix_first_access", { p_id: crypto.randomUUID(), p_domain: "x.example", p_admin_name: "Xis", p_admin_email: "x@x.example" }],
  ["platform_save_admin", { p_email: "x@x.example", p_name: "Xis", p_status: "active" }],
  ["platform_save_terms", { p_kind: "terms_of_use", p_body: "texto que não pode ser gravado" }],
];

let owner: Db, helena: Db;

beforeAll(async () => {
  await resetData();
  [owner, helena] = await Promise.all([signIn(OWNER), activate("helena.prado@aurora.example")]);
  await withMfa(helena);
}, 60_000);

describe("quem é dono da plataforma", () => {
  test("administrador de um cliente e visitante não alcançam nada da plataforma", async () => {
    expect((await state(helena)).platform).toBe(false);
    for (const [fn, args] of [...READS, ...WRITES]) {
      expect(code(await helena.rpc(fn, args)), fn).toBe("FORBIDDEN");
      expect((await anon().rpc(fn, args)).error, fn).not.toBeNull();
    }
    expect((await helena.rpc("authorize_platform_admin", { p_email: "h@h.example", p_full_name: "H" })).error).not.toBeNull();
  });

  test("dono sem a segunda etapa não lê nem altera", async () => {
    expect(await state(owner)).toMatchObject({ platform: true, state: "unregistered", aal: "aal1" });
    for (const [fn, args] of [...READS, ...WRITES]) expect(code(await owner.rpc(fn, args)), fn).toBe("MFA_REQUIRED");
    await withMfa(owner);
    expect((await owner.rpc("platform_clients")).data).toMatchObject({ active: 2, suspended: 0 });
  });

  test("e-mail vizinho do dono continua recusado", async () => {
    expect(code(await anon().auth.signInWithOtp({ email: "outra@plataforma.example" }))).toContain("DOMAIN_NOT_ALLOWED");
  });

  test("sessão por senha não vale como dono", async () => {
    await sql(`update auth.users set encrypted_password = extensions.crypt('senha-do-invasor-1', extensions.gen_salt('bf')) where email = $1`, [OWNER]);
    const db = anon();
    expect((await db.auth.signInWithPassword({ email: OWNER, password: "senha-do-invasor-1" })).error).toBeNull();
    expect((await state(db)).platform).toBeFalsy();
    expect(code(await db.rpc("platform_clients"))).toBe("FORBIDDEN");
  });

  test("dono não enxerga nenhum dado dentro dos clientes", async () => {
    const tables = await sql<{ relname: string }>(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'select')`);
    expect(tables.length).toBeGreaterThan(20);
    for (const { relname } of tables) expect((await owner.from(relname).select("*")).data ?? [], relname).toEqual([]);
    expect((await owner.rpc("my_context")).data).toBeNull();
    expect((await owner.rpc("search_people", { p_query: "" })).data.people).toEqual([]);
    expect((await owner.rpc("admin_metrics")).error).not.toBeNull();
  });
});

describe("cadastro de clientes", () => {
  let org: string;

  test("recusa domínio público, em uso, inválido ou diferente do e-mail", async () => {
    const attempt = async (p_domain: string, p_admin_email: string) => code(await owner.rpc("platform_create_client", { ...NEW, p_domain, p_admin_email }));
    expect(await attempt("gmail.com", "a@gmail.com")).toBe("PUBLIC_DOMAIN");
    expect(await attempt("aurora.example", "a@aurora.example")).toBe("DOMAIN_TAKEN");
    expect(await attempt("semponto", "a@semponto")).toBe("INVALID_DOMAIN");
    expect(await attempt("cafe.example", "a@outro.example")).toBe("ADMIN_DOMAIN");
    expect(await sql("select 1 from public.organizations")).toHaveLength(2);
  });

  test("cria a rede pronta e o nome repetido não atrapalha", async () => {
    const made = await owner.rpc("platform_create_client", NEW);
    expect(code(made)).toBeNull();
    org = made.data;
    expect((await owner.rpc("platform_client", { p_id: org })).data).toMatchObject({
      name: "Café São João", status: "active", companies: 1, roster: 1, accounts: 0, domains: ["cafe.example"],
      admin: { name: "Rita Alves", email: "rita@cafe.example", pending: true } });
    const twin = await owner.rpc("platform_create_client", { ...NEW, p_domain: "cafe2.example", p_admin_email: "r@cafe2.example" });
    expect(code(twin)).toBeNull();
    expect((await sql<{ slug: string }>("select slug from public.organizations where name = $1 order by slug", [NEW.p_name])).map((x) => x.slug)).toEqual(["cafe-sao-joao", "cafe-sao-joao-2"]);
    expect((await owner.rpc("platform_clients", { p_query: "sao joao" })).data.clients).toHaveLength(2);
  });

  test("corrige o primeiro acesso e solta quem entrou pelo domínio errado", async () => {
    const wrong = await signIn("alguem@cafe.example");
    expect((await wrong.rpc("activate_membership")).data.state).toBe("pending");
    expect(code(await owner.rpc("platform_fix_first_access", { p_id: org, p_domain: "aurora.example", p_admin_name: "Rita Alves", p_admin_email: "rita@aurora.example" }))).toBe("DOMAIN_TAKEN");
    expect(code(await owner.rpc("platform_fix_first_access", { p_id: org, p_domain: "cafesj.example", p_admin_name: "Rita Alves", p_admin_email: "rita.alves@cafesj.example" }))).toBeNull();
    expect((await state(wrong)).state).toBe("unregistered");
    expect(code(await anon().auth.signInWithOtp({ email: "rita@cafe.example" }))).toContain("DOMAIN_NOT_ALLOWED");
  });

  test("o primeiro administrador entra, administra só a própria rede e a correção se encerra", async () => {
    const rita = await withMfa(await activate("rita.alves@cafesj.example"));
    expect((await rita.rpc("my_context")).data.permissions["roles.assign"]).toBe(true);
    expect((await rita.from("organizations").select("name")).data).toEqual([{ name: NEW.p_name }]);
    expect(code(await rita.rpc("platform_clients"))).toBe("FORBIDDEN");
    expect(code(await owner.rpc("platform_fix_first_access", { p_id: org, p_domain: "plataforma.example", p_admin_name: "Lia Fontes", p_admin_email: OWNER }))).toBe("FIRST_ACCESS_DONE");

    expect(code(await owner.rpc("platform_set_client_status", { p_id: org, p_status: "inactive", p_reason: "" }))).toBe("REASON_REQUIRED");
    expect(code(await owner.rpc("platform_set_client_status", { p_id: org, p_status: "inactive", p_reason: "Contrato encerrado" }))).toBeNull();
    expect((await state(rita)).state).toBe("blocked");
    expect((await rita.from("organizations").select("name")).data).toEqual([]);
    expect((await state(helena)).state).toBe("active");
    expect(code(await anon().auth.signInWithOtp({ email: "novo@cafesj.example" }))).toContain("DOMAIN_NOT_ALLOWED");

    await owner.rpc("platform_set_client_status", { p_id: org, p_status: "active", p_reason: "Contrato renovado" });
    expect((await state(rita)).state).toBe("active");
    const logs = (await rita.from("audit_logs").select("actor_label, actor_id").eq("action", "organization.suspended")).data;
    expect(logs).toEqual([{ actor_label: "equipe FLOW Connect", actor_id: null }]);
    const own = (await rita.from("audit_logs").select("actor_label").eq("action", "member.activated")).data;
    expect(own).toEqual([{ actor_label: "rita.alves@cafesj.example" }]);
  });

  test("os textos padrão valem só para clientes novos", async () => {
    const before = await sql("select body from public.terms_versions where org_id = $1 order by kind", [org]);
    const original = (await owner.rpc("platform_terms")).data.find((t: { kind: string }) => t.kind === "terms_of_use");
    expect(code(await owner.rpc("platform_save_terms", { p_kind: "terms_of_use", p_body: "Texto revisado para os próximos clientes." }))).toBeNull();
    const next = await owner.rpc("platform_create_client", { ...NEW, p_domain: "cafe3.example", p_admin_email: "r@cafe3.example" });
    expect(await sql("select body from public.terms_versions where org_id = $1 and kind = 'terms_of_use'", [next.data])).toEqual([{ body: "Texto revisado para os próximos clientes." }]);
    expect(await sql("select body from public.terms_versions where org_id = $1 order by kind", [org])).toEqual(before);
    await sql("update private.platform_terms set body = $1, reviewed_at = $2 where kind = 'terms_of_use'", [original.body, original.reviewed_at]);
  });
});

describe("equipe da plataforma", () => {
  test("autoriza outra pessoa, não retira a si e nunca fica sem dono", async () => {
    const other = "davi.rocha@externo.example";
    expect(code(await owner.rpc("platform_save_admin", { p_email: other, p_name: "Davi Rocha", p_status: "active" }))).toBeNull();
    const davi = await withMfa(await signIn(other));
    expect((await davi.rpc("platform_clients")).error).toBeNull();
    expect(code(await owner.rpc("platform_save_admin", { p_email: OWNER, p_name: "Lia", p_status: "inactive" }))).toBe("SELF_CHANGE");

    const out = await Promise.all([
      owner.rpc("platform_save_admin", { p_email: other, p_name: "Davi Rocha", p_status: "inactive" }),
      davi.rpc("platform_save_admin", { p_email: OWNER, p_name: "Lia Fontes", p_status: "inactive" }),
    ]);
    expect(out.map(code).sort()).toEqual(["FORBIDDEN", null].sort());
    expect(await sql("select 1 from private.platform_admins where status = 'active'")).toHaveLength(1);
    await sql("update private.platform_admins set status = 'active' where email = $1", [OWNER]);
  });

  test("o dono também pode ser administrador de um cliente, sem misturar os papéis", async () => {
    const mine = await owner.rpc("platform_create_client", { ...NEW, p_name: "Plataforma", p_domain: "plataforma.example", p_admin_name: "Lia Fontes", p_admin_email: OWNER });
    expect(code(mine)).toBeNull();
    expect((await owner.rpc("activate_membership")).data).toMatchObject({ state: "terms", platform: true });
    const terms = (await owner.rpc("my_pending_terms")).data as { id: string }[];
    await owner.rpc("accept_terms", { p_terms: terms.map((t) => t.id) });
    expect((await owner.from("organizations").select("id")).data).toEqual([{ id: mine.data }]);
    expect(await sql("select 1 from public.audit_logs where org_id <> $1 and actor_label = $2", [mine.data, OWNER])).toHaveLength(0);
  });

  test("o histórico da plataforma não pode ser alterado", async () => {
    await expect(sql("delete from private.platform_logs")).rejects.toThrow("AUDIT_IMMUTABLE");
    expect(await id("private.platform_admins", "email", OWNER)).toBeTruthy();
  });
});
