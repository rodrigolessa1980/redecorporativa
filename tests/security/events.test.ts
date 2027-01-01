import { randomUUID } from "node:crypto";
import { Client } from "pg";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { activate, anon, type Db, DB_URL, id, resetData, sql, withMfa } from "../helpers/local";

const E = {
  helena: "helena.prado@aurora.example", marina: "marina.lopes@aurora.example", bruno: "bruno.sales@aurora.example",
  caio: "caio.nunes@vertice.example", livia: "livia.ramos@vertice.example", rafael: "rafael.kim@nativa.example",
  otavio: "otavio.reis@boreal.example",
};
type Name = keyof typeof E;
const AURORA = ["helena", "marina", "bruno", "caio", "livia", "rafael"] as Name[];
const db = {} as Record<Name, Db>;
const uid = {} as Record<Name, string>;
let aurora = "";
type Res = { data: unknown; error: { message: string; code?: string } | null };
const code = (r: { error: { message: string } | null }) => r.error?.message ?? null;
const ok = <T = string>(r: Res): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };

type Event = { id: string; title: string; status: string; going: number; maybe: number; waitlist: number; mine: string | null; promoted: boolean; changed: boolean;
  starts_at: string; ends_at: string; position: number; people: { id: string; name: string; status: string }[]; organizer: { name: string } | null;
  can_edit: boolean; can_cancel: boolean; can_answer: boolean; cancel_reason: string | null };
type Page = { events: Event[]; next: { at: string; id: string } | null };

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const fields = (over: Record<string, unknown> = {}) => ({
  p_id: null, p_request: randomUUID(), p_title: "Encontro de teste", p_description: "Um evento criado nos testes", p_category: "sport", p_date: day(10), p_start: "19:00", p_end: "21:00",
  p_timezone: "America/Sao_Paulo", p_location: "Praça Fictícia", p_capacity: null, p_rules: null, p_audience: "organization", p_community: null,
  p_official: false, p_cover: null, p_publish: true, ...over });
const save = (who: Name, over = {}) => db[who].rpc("save_event", fields(over));
const event = async (who: Name, over = {}) => ok<{ id: string }>(await save(who, over)).id;
const rsvp = (who: Name, p_event: string, p_status = "going") => db[who].rpc("rsvp_event", { p_event, p_status });
const get = async (who: Name, p_id: string) => (await db[who].rpc("get_event", { p_id })).data as Event | null;
const list = async (who: Name, over = {}) => ok<Page>(await db[who].rpc("list_events", over));
const statuses = async (e: string) => Object.fromEntries((await sql<{ user_id: string; status: string }>("select user_id, status from public.event_participants where event_id = $1", [e]))
  .map((r) => [(Object.keys(uid) as Name[]).find((k) => uid[k] === r.user_id), r.status]));
const community = async (who: Name, name: string, members_only = false) => ok(await db[who].rpc("save_community", {
  p_id: null, p_name: name, p_description: "Uma comunidade criada nos testes", p_rules: null, p_category: "sport", p_members_only: members_only }));
const comment = (who: Name, p_event: string, p_body = "Oi", p_parent: string | null = null) => db[who].rpc("add_event_comment", { p_event, p_parent, p_body });

beforeAll(async () => {
  await resetData();
  await Promise.all((Object.keys(E) as Name[]).map(async (k) => {
    db[k] = await activate(E[k]);
    await db[k].rpc("save_my_profile", { p_display_name: k[0].toUpperCase() + k.slice(1), p_nickname: null, p_bio: null });
    uid[k] = await id("public.users", "email", E[k]);
  }));
  aurora = await id("public.organizations", "slug", "grupo-aurora");
}, 60_000);
// O limite por pessoa tem teste próprio, no fim.
beforeEach(() => sql("delete from private.action_log"));

describe("superfície", () => {
  test("visitante não lê nem executa, e ninguém escreve direto", async () => {
    for (const t of ["events", "event_participants"]) {
      expect((await anon().from(t).select("*")).error, t).not.toBeNull();
      expect((await db.caio.from(t).insert({ org_id: aurora })).error?.code, t).toBe("42501");
      expect((await db.caio.from(t).update({ org_id: aurora }).eq("org_id", aurora)).error?.code, t).toBe("42501");
      expect((await db.caio.from(t).delete().eq("org_id", aurora)).error?.code, t).toBe("42501");
    }
    expect((await anon().rpc("list_events")).error).not.toBeNull();
  });
});

describe("AC17 · vagas e lista de espera", () => {
  test("respostas simultâneas nunca passam do limite", async () => {
    const e = await event("helena", { p_capacity: 3 });
    const answers = await Promise.all(AURORA.slice(1).map((w) => rsvp(w, e)));
    expect(answers.map((r) => ok(r)).sort()).toEqual(["going", "going", "waitlist", "waitlist", "waitlist"]);
    expect(await get("caio", e)).toMatchObject({ going: 3, waitlist: 3 });
  });

  test("a segunda resposta espera a primeira terminar antes de contar as vagas", async () => {
    const e = await event("helena", { p_capacity: 2 });
    const session = async (w: Name) => {
      const c = new Client({ connectionString: DB_URL });
      await c.connect();
      await c.query("begin");
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: uid[w], role: "authenticated", aal: "aal1", amr: [{ method: "otp" }] })]);
      await c.query("set local role authenticated");
      return { ask: () => c.query("select public.rsvp_event($1, 'going') as s", [e]).then((r) => r.rows[0].s as string), end: () => c.query("commit").then(() => c.end()) };
    };
    const [a, b] = [await session("caio"), await session("livia")];
    expect(await a.ask()).toBe("going");
    let second: string | undefined;
    const waiting = b.ask().then((s) => { second = s; });
    await new Promise((r) => setTimeout(r, 300));
    expect(second).toBeUndefined();
    await a.end(); await waiting; await b.end();
    expect(second).toBe("waitlist");
  });

  test("desistência chama o próximo por ordem de chegada", async () => {
    const e = await event("helena", { p_capacity: 1 });
    for (const w of ["caio", "livia", "rafael"] as Name[]) expect(ok(await rsvp(w, e))).toBe("waitlist");
    expect((await get("livia", e))?.position).toBe(2);
    // Insistir não muda o lugar na fila.
    expect(ok(await rsvp("caio", e))).toBe("waitlist");
    ok(await rsvp("helena", e, "declined"));
    expect(await statuses(e)).toEqual({ helena: "declined", caio: "going", livia: "waitlist", rafael: "waitlist" });
    expect(await get("caio", e)).toMatchObject({ mine: "going", promoted: true });
    // Quem volta entra no fim.
    expect(ok(await rsvp("helena", e))).toBe("waitlist");
    ok(await rsvp("caio", e, "maybe"));
    expect(await statuses(e)).toEqual({ helena: "waitlist", caio: "maybe", livia: "going", rafael: "waitlist" });
  });

  test("entradas e desistências misturadas ao mesmo tempo mantêm vagas exatas", async () => {
    const e = await event("helena", { p_capacity: 2 });
    for (let round = 0; round < 4; round++) {
      const all = await Promise.all(AURORA.flatMap((w, i) => [rsvp(w, e, (i + round) % 3 ? "going" : "declined"), rsvp(w, e, (i * round) % 2 ? "maybe" : "going")]));
      expect(all.map(code).filter(Boolean)).toEqual([]);
      const s = Object.values(await statuses(e)), going = s.filter((x) => x === "going").length;
      expect(going).toBeLessThanOrEqual(2);
      if (s.includes("waitlist")) expect(going).toBe(2);
    }
  });

  test("aumentar o limite chama a fila; reduzir abaixo dos confirmados é recusado", async () => {
    const e = await event("helena", { p_capacity: 1 });
    for (const w of ["caio", "livia", "rafael"] as Name[]) ok(await rsvp(w, e));
    ok(await save("helena", { p_id: e, p_capacity: 3 }));
    expect(await statuses(e)).toEqual({ helena: "going", caio: "going", livia: "going", rafael: "waitlist" });
    expect(code(await save("helena", { p_id: e, p_capacity: 2 }))).toBe("CAPACITY_BELOW");
    ok(await save("helena", { p_id: e, p_capacity: null }));
    expect((await statuses(e)).rafael).toBe("going");
  });

  test("a fila pula quem não pode mais participar, e a vaga de quem perde o acesso volta", async () => {
    const e = await event("caio", { p_capacity: 2 });
    for (const w of ["bruno", "livia", "rafael"] as Name[]) ok(await rsvp(w, e));
    expect(await statuses(e)).toEqual({ caio: "going", bruno: "going", livia: "waitlist", rafael: "waitlist" });
    ok(await db.caio.rpc("block_user", { p_user: uid.livia, p_block: true }));
    expect(await statuses(e)).toEqual({ caio: "going", bruno: "going", rafael: "waitlist" });
    await withMfa(db.helena);
    ok(await db.helena.rpc("admin_set_membership", { p_user: uid.bruno, p_status: "suspended", p_reason: "Teste de suspensão" }));
    expect(await statuses(e)).toEqual({ caio: "going", rafael: "going" });
    ok(await db.helena.rpc("admin_set_membership", { p_user: uid.bruno, p_status: "active", p_reason: "Fim do teste" }));
    ok(await db.caio.rpc("block_user", { p_user: uid.livia, p_block: false }));
  });

  test("sair de comunidade fechada ou mudar de setor libera a vaga", async () => {
    const c = await community("caio", "Fechada dos testes", true);
    for (const w of ["livia", "rafael"] as Name[]) ok(await db[w].rpc("join_community", { p_community: c }));
    const e = await event("caio", { p_community: c, p_capacity: 2 });
    for (const w of ["livia", "rafael"] as Name[]) ok(await rsvp(w, e));
    ok(await db.livia.rpc("leave_community", { p_community: c }));
    expect(await statuses(e)).toEqual({ caio: "going", rafael: "going" });
    expect(await get("livia", e)).toBeNull();

    const d = await event("caio", { p_audience: "company", p_capacity: 2 });
    ok(await rsvp("livia", d));
    await sql("update public.employee_roster set company_id = (select company_id from public.employee_roster where work_email = $2), branch_id = null, department_id = null where work_email = $1", [E.livia, E.rafael]);
    expect(await statuses(d)).toEqual({ caio: "going" });
    await sql(`update public.employee_roster r set company_id = l.company_id, branch_id = l.branch_id, department_id = l.department_id
      from public.employee_roster l where r.work_email = $1 and l.work_email = $2`, [E.livia, E.caio]);
  });

  test("quem organiza é suspenso: o evento some e volta com as respostas", async () => {
    const e = await event("livia", { p_capacity: 2 });
    ok(await rsvp("rafael", e));
    ok(await db.helena.rpc("admin_set_membership", { p_user: uid.livia, p_status: "suspended", p_reason: "Teste de suspensão" }));
    expect(await get("rafael", e)).toBeNull();
    expect(code(await rsvp("caio", e))).toBe("NOT_FOUND");
    ok(await db.helena.rpc("admin_set_membership", { p_user: uid.livia, p_status: "active", p_reason: "Fim do teste" }));
    expect((await statuses(e)).rafael).toBe("going");
  });

  test("não aceita pular a fila, responder depois do início nem a evento cancelado", async () => {
    const e = await event("helena");
    expect(code(await rsvp("caio", e, "waitlist"))).toBe("INVALID_INPUT");
    await sql("update public.events set starts_at = now() - interval '1 minute' where id = $1", [e]);
    expect(code(await rsvp("caio", e))).toBe("EVENT_CLOSED");
    const c = await event("helena");
    ok(await db.helena.rpc("cancel_event", { p_event: c, p_reason: "Chuva forte" }));
    expect(code(await rsvp("caio", c))).toBe("EVENT_CLOSED");
  });
});

describe("AC05 e AC06 · quem alcança o evento", () => {
  test.each([
    ["organization", ["livia", "bruno", "rafael"]], ["company", ["livia"]], ["branch", ["livia"]], ["department", ["livia"]], ["connections", []],
  ] as [string, Name[]][])("%s", async (audience, allowed) => {
    const e = await event("caio", { p_audience: audience });
    for (const who of ["livia", "bruno", "rafael"] as Name[]) {
      const sees = allowed.includes(who);
      expect((await get(who, e)) !== null, who).toBe(sees);
      expect((await list(who, { p_limit: 200 })).events.some((x) => x.id === e), who).toBe(sees);
      expect((await db[who].from("events").select("id").eq("id", e)).data, who).toHaveLength(sees ? 1 : 0);
      expect(code(await rsvp(who, e)), who).toBe(sees ? null : "NOT_FOUND");
    }
  });

  test("outra organização não alcança nada, nem com o identificador", async () => {
    const e = await event("caio");
    const c = ok<{ id: string }>(await comment("livia", e));
    expect(await get("otavio", e)).toBeNull();
    for (const r of [await rsvp("otavio", e), await comment("otavio", e), await db.otavio.rpc("cancel_event", { p_event: e, p_reason: "Invasão" }), await save("otavio", { p_id: e }),
      await db.otavio.rpc("delete_event_draft", { p_event: e }), await db.otavio.rpc("like_comment", { p_id: c.id, p_like: true }),
      await db.otavio.rpc("report_content", { p_type: "event", p_id: e, p_reason: "spam", p_details: null })]) expect(code(r)).toBe("NOT_FOUND");
    expect(ok(await db.otavio.rpc("event_comments", { p_event: e }))).toEqual([]);
    expect((await list("otavio", { p_limit: 200 })).events).toEqual([]);
    for (const t of ["events", "event_participants", "comments"]) expect((await db.otavio.from(t).select("org_id").eq("org_id", aurora)).data, t).toEqual([]);
  });

  test("rascunho só existe para quem criou", async () => {
    const e = await event("caio", { p_publish: false });
    expect(await get("livia", e)).toBeNull();
    expect(code(await rsvp("livia", e))).toBe("NOT_FOUND");
    expect((await list("caio", { p_limit: 200 })).events.some((x) => x.id === e)).toBe(false);
    expect((await list("caio", { p_scope: "mine", p_limit: 200 })).events.find((x) => x.id === e)?.status).toBe("draft");
    expect(code(await db.livia.rpc("delete_event_draft", { p_event: e }))).toBe("NOT_FOUND");
    ok(await save("caio", { p_id: e, p_publish: true }));
    expect(await get("livia", e)).toMatchObject({ status: "scheduled", going: 1 });
    expect(code(await db.caio.rpc("delete_event_draft", { p_event: e }))).toBe("NOT_FOUND");
  });

  test("recusa não aparece para ninguém; talvez e fila só para quem organiza", async () => {
    const e = await event("caio", { p_capacity: 1 });
    ok(await rsvp("bruno", e, "declined")); ok(await rsvp("livia", e, "maybe")); ok(await rsvp("rafael", e));
    expect((await get("caio", e))!.people.map((p) => [p.name, p.status])).toEqual([["Caio", "going"], ["Livia", "maybe"], ["Rafael", "waitlist"]]);
    expect((await get("helena", e))!.people.map((p) => p.name)).toEqual(["Caio"]);
    expect(JSON.stringify(await get("caio", e))).not.toContain("declined");
    expect((await db.caio.from("event_participants").select("user_id").eq("event_id", e)).data).toEqual([{ user_id: uid.caio }]);
  });
});

describe("organização do evento", () => {
  test("só quem organiza altera; responsável pela comunidade cancela", async () => {
    const c = await community("bruno", "Churrasco dos testes");
    expect(code(await save("caio", { p_community: c }))).toBe("FORBIDDEN");
    ok(await db.caio.rpc("join_community", { p_community: c }));
    const e = await event("caio", { p_community: c });
    expect(code(await save("livia", { p_id: e }))).toBe("FORBIDDEN");
    expect(code(await save("bruno", { p_id: e, p_community: c }))).toBe("FORBIDDEN");
    expect(code(await db.livia.rpc("cancel_event", { p_event: e, p_reason: "Porque sim" }))).toBe("FORBIDDEN");
    expect(await get("bruno", e)).toMatchObject({ can_edit: false, can_cancel: true });
    expect(code(await db.bruno.rpc("cancel_event", { p_event: e, p_reason: " " }))).toBe("REASON_REQUIRED");
    ok(await db.bruno.rpc("cancel_event", { p_event: e, p_reason: "Fora do combinado" }));
    expect(await sql("select 1 from public.audit_logs where action = 'event.cancelled' and target_id = $1", [e])).toHaveLength(1);
  });

  test("evento oficial exige permissão, escopo e segunda etapa", async () => {
    const official = { p_official: true };
    expect(code(await save("caio", official))).toBe("FORBIDDEN");
    const alimentos = await id("public.companies", "name", "Aurora Alimentos");
    ok(await db.helena.rpc("assign_role", { p_user: uid.marina, p_role: await id("public.roles", "key", "rh"), p_company: alimentos }));
    expect(code(await save("marina", { ...official, p_audience: "company" }))).toBe("MFA_REQUIRED");
    await withMfa(db.marina);
    expect(code(await save("marina", official))).toBe("FORBIDDEN");
    const e = await event("marina", { ...official, p_audience: "company" });
    expect(await get("bruno", e)).toMatchObject({ going: 0, organizer: { name: "Marina" } });
    expect(await get("caio", e)).toBeNull();
    // O evento é da empresa: outra pessoa com permissão altera, e bloquear quem cadastrou não o esconde.
    ok(await save("helena", { p_id: e, p_audience: "company", p_title: "Oficial revisto" }));
    ok(await db.bruno.rpc("block_user", { p_user: uid.marina, p_block: true }));
    expect(await get("bruno", e)).toMatchObject({ title: "Oficial revisto", organizer: null });
    ok(await db.bruno.rpc("block_user", { p_user: uid.marina, p_block: false }));
    expect(code(await save("marina", { ...official, p_audience: "connections" }))).toBe("INVALID_INPUT");
  });

  test("público fica travado depois da primeira resposta; mudança de local avisa quem já respondeu", async () => {
    const e = await event("caio", { p_audience: "company" });
    ok(await save("caio", { p_id: e, p_audience: "organization" }));
    ok(await rsvp("livia", e));
    expect(code(await save("caio", { p_id: e, p_audience: "company" }))).toBe("AUDIENCE_LOCKED");
    ok(await save("caio", { p_id: e, p_title: "Só o título" }));
    expect((await get("livia", e))?.changed).toBe(false);
    ok(await save("caio", { p_id: e, p_location: "Outro lugar" }));
    expect((await get("livia", e))?.changed).toBe(true);
    ok(await rsvp("livia", e));
    expect(await get("livia", e)).toMatchObject({ changed: false, mine: "going" });
  });

  test("horário segue o fuso do local, e término depois da meia-noite vale o dia seguinte", async () => {
    const e = await event("caio", { p_date: day(20), p_start: "22:00", p_end: "01:00", p_timezone: "America/Manaus" });
    const seen = (await get("caio", e))!;
    expect(seen.starts_at.slice(0, 16)).toBe(`${day(21)}T02:00`);
    expect(Date.parse(seen.ends_at) - Date.parse(seen.starts_at)).toBe(3 * 3_600_000);
    // No calendário entra no dia do local, não no dia em UTC.
    expect((await list("caio", { p_scope: "range", p_from: day(20), p_to: day(20) })).events.map((x) => x.id)).toContain(e);
    expect((await list("caio", { p_scope: "range", p_from: day(21), p_to: day(21) })).events.map((x) => x.id)).not.toContain(e);
    expect(code(await save("caio", { p_date: day(-2) }))).toBe("EVENT_PAST");
    expect(code(await save("caio", { p_timezone: "Mars/Olympus" }))).toBe("INVALID_INPUT");
  });

  test("repetir o mesmo envio cria um só evento", async () => {
    const args = fields();
    const made = await Promise.all([1, 2, 3].map(() => db.caio.rpc("save_event", args)));
    expect(new Set(made.map((r) => ok<{ id: string }>(r).id)).size).toBe(1);
  });

  test("cancelado segue visível, com motivo, só para quem contava com ele", async () => {
    const e = await event("caio");
    ok(await rsvp("livia", e));
    ok(await db.caio.rpc("cancel_event", { p_event: e, p_reason: "Chuva forte" }));
    const has = async (w: Name) => (await list(w, { p_limit: 200 })).events.some((x) => x.id === e);
    expect([await has("livia"), await has("caio"), await has("rafael")]).toEqual([true, true, false]);
    expect(await get("livia", e)).toMatchObject({ status: "cancelled", cancel_reason: "Chuva forte", can_answer: false });
    expect(code(await comment("livia", e))).toBe("INVALID_STATE");
    expect(code(await save("caio", { p_id: e }))).toBe("EVENT_CLOSED");
  });

  test("o que terminou vira histórico", async () => {
    const e = await event("rafael");
    await sql("update public.events set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = $1", [e]);
    expect(await get("caio", e)).toMatchObject({ status: "done", can_edit: false, can_cancel: false });
    expect((await list("caio", { p_scope: "past" })).events.map((x) => x.id)).toEqual([e]);
    expect(code(await save("rafael", { p_id: e }))).toBe("EVENT_CLOSED");
  });

  test("paginação não repete nem pula", async () => {
    const c = await community("rafael", "Paginação");
    const made: string[] = [];
    for (let i = 0; i < 5; i++) made.push(await event("rafael", { p_community: c, p_date: day(30 + (i >> 1)) }));
    const seen: string[] = [];
    let next = null as Page["next"];
    do {
      const r = await list("caio", { p_community: c, p_limit: 2, p_after: next?.at ?? null, p_after_id: next?.id ?? null });
      seen.push(...r.events.map((x) => x.id)); next = r.next;
    } while (next);
    expect([...seen].sort()).toEqual([...made].sort());
    expect(new Set(seen).size).toBe(5);
  });
});

describe("comentários, capa e moderação", () => {
  test("comentários seguem quem alcança o evento", async () => {
    const e = await event("caio", { p_audience: "company" }), other = await event("caio");
    const c = ok<{ id: string }>(await comment("livia", e, "Levo a bola"));
    expect(code(await comment("rafael", e))).toBe("NOT_FOUND");
    expect(ok(await db.rafael.rpc("event_comments", { p_event: e }))).toEqual([]);
    expect((await db.rafael.from("comments").select("id").eq("id", c.id)).data).toEqual([]);
    expect(code(await db.rafael.rpc("like_comment", { p_id: c.id, p_like: true }))).toBe("NOT_FOUND");
    expect(code(await db.rafael.rpc("report_content", { p_type: "comment", p_id: c.id, p_reason: "spam", p_details: null }))).toBe("NOT_FOUND");
    expect(code(await comment("caio", other, "fora", c.id))).toBe("NOT_FOUND");
    ok(await db.caio.rpc("like_comment", { p_id: c.id, p_like: true }));
    ok(await comment("caio", e, "Boa", c.id));
    expect(ok<unknown[]>(await db.livia.rpc("event_comments", { p_event: e }))).toHaveLength(2);
    ok(await db.livia.rpc("delete_comment", { p_id: c.id }));
    expect(ok(await db.caio.rpc("event_comments", { p_event: e }))).toEqual([]);
  });

  test("capa segue o evento e não pode ser arquivo de outra pessoa", async () => {
    const image = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#0af" } }).webp().toBuffer();
    const path = `${aurora}/${uid.caio}/${randomUUID()}.webp`;
    expect((await db.caio.storage.from("events").upload(path, image, { contentType: "image/webp" })).error).toBeNull();
    expect(code(await save("livia", { p_cover: path }))).toBe("INVALID_INPUT");
    const reads = async (w: Name) => (await db[w].storage.from("events").download(path)).data !== null;
    expect(await reads("livia")).toBe(false);
    const e = await event("caio", { p_cover: path, p_audience: "company" });
    expect([await reads("livia"), await reads("rafael"), await reads("otavio")]).toEqual([true, false, false]);
    await db.caio.storage.from("events").remove([path]);
    expect(await reads("livia")).toBe(true);
    expect(ok<{ unused: string }>(await save("caio", { p_id: e, p_audience: "company" })).unused).toBe(path);
  });

  test("moderação retira o evento denunciado", async () => {
    const e = await event("caio", { p_title: "Evento impróprio" });
    ok(await db.livia.rpc("report_content", { p_type: "event", p_id: e, p_reason: "inappropriate", p_details: null }));
    const queue = ok<{ id: string; target_type: string; evidence: string }[]>(await db.helena.rpc("moderation_queue", {}));
    const r = queue.find((x) => x.target_type === "event")!;
    expect(r.evidence).toContain("Evento impróprio");
    ok(await db.helena.rpc("decide_report", { p_id: r.id, p_remove: true, p_justification: "Fere as regras" }));
    expect([await get("livia", e), await get("caio", e)]).toEqual([null, null]);
    expect(code(await rsvp("livia", e))).toBe("NOT_FOUND");
  });
});

test("limite de eventos por pessoa contra automação", async () => {
  const results = [];
  for (let i = 0; i < 21; i++) results.push(code(await save("rafael", { p_publish: false })));
  expect(results.filter(Boolean)).toEqual(["TOO_MANY"]);
});
