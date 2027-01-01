import { randomUUID } from "node:crypto";
import { Client } from "pg";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { activate, anon, type Db, DB_URL, id, resetData, sql, withMfa } from "../helpers/local";

// Helena administra o grupo, Bruno é curador só da Aurora Alimentos. Caio e Lívia são da Vértice, Rafael da Nativa, Otávio de outra organização.
const E = {
  helena: "helena.prado@aurora.example", marina: "marina.lopes@aurora.example", bruno: "bruno.sales@aurora.example",
  caio: "caio.nunes@vertice.example", livia: "livia.ramos@vertice.example", rafael: "rafael.kim@nativa.example",
  otavio: "otavio.reis@boreal.example",
};
type Name = keyof typeof E;
const db = {} as Record<Name, Db>;
const uid = {} as Record<Name, string>;
const company = { aurora: "", vertice: "", nativa: "", boreal: "" };
let aurora = "";
type Res = { data: unknown; error: { message: string; code?: string } | null };
const code = (r: { error: { message: string } | null }) => r.error?.message ?? null;
const ok = <T = string>(r: Res): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };

type Reply = { id: string; parent_id: string | null; body: string; accepted: boolean; supports: number; author: { name: string } | null; files: { id: string; name: string }[] };
type Question = { id: string; title: string; stage: string; answers: number; replies: Reply[]; can_handle: boolean; can_delete: boolean; author: { name: string } | null;
  files: { id: string; name: string; mime: string }[]; article: { id: string; state: string; fresh: boolean } | null; history: { from: string | null; to: string; note: string | null }[] };
type Article = { id: string; title: string; problem: string; solution: string; state: string; version: number; overdue: boolean; can_curate: boolean; audience: string; author: { name: string } | null;
  question: { id: string } | null; people: { name: string }[]; versions: { version: number }[]; files: { id: string }[] };
type Page<T> = { items: T[]; more: boolean };

const fields = (over: Record<string, unknown> = {}) => ({
  p_request: randomUUID(), p_title: "Como conferir duas planilhas?", p_problem: "Toda semana comparo duas planilhas linha por linha.", p_context: null,
  p_category: "systems", p_tags: ["Excel"], p_audience: "organization", p_about_company: null, p_about_department: null, p_assignee: null, p_files: [], ...over });
const ask = async (who: Name, over = {}) => ok(await db[who].rpc("create_question", fields(over)));
const reply = (who: Name, p_question: string, p_body = "Use PROCX", over = {}) =>
  db[who].rpc("add_answer", { p_request: randomUUID(), p_question, p_parent: null, p_kind: "solution", p_body, p_files: [], ...over });
const answer = async (who: Name, q: string, body?: string, over = {}) => ok(await reply(who, q, body, over));
const accept = (who: Name, p_question: string, p_answer: string, p_publish = true) => db[who].rpc("accept_answer", { p_question, p_answer, p_publish });
const reopen = (who: Name, p_id: string, p_reason = "Parou de funcionar") => db[who].rpc("reopen_question", { p_id, p_reason });
const question = async (who: Name, p_id: string) => (await db[who].rpc("get_question", { p_id })).data as Question | null;
const article = async (who: Name, p_id: string) => (await db[who].rpc("get_article", { p_id })).data as Article | null;
const search = async (who: Name, over = {}) => ok<Page<Article>>(await db[who].rpc("search_articles", over)).items.map((a) => a.id);
const list = async (who: Name, over = {}) => ok<Page<Question>>(await db[who].rpc("list_questions", { p_view: "all", ...over })).items.map((q) => q.id);
const state = (who: Name, p_id: string, p_state: string, p_note: string | null = "Motivo registrado") => db[who].rpc("set_article_state", { p_id, p_state, p_note });
/** Dúvida resolvida e publicada. */
const solved = async (over = {}, author: Name = "caio", helper: Name = "livia") => {
  const q = await ask(author, over), a = await answer(helper, q);
  return { q, a, k: ok(await accept(author, q, a)) };
};
const manual = (over = {}) => ({ p_id: null, p_version: null, p_title: "Como pedir acesso ao sistema", p_problem: "Quem chega não sabe por onde começar.", p_solution: "Abra um chamado no portal.",
  p_category: "systems", p_tags: [], p_audience: "organization", p_about_company: null, p_about_department: null, p_next_review: null, p_note: null, ...over });

const webp = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#0af" } }).webp().toBuffer();
const upload = async (who: Name, ext = "pdf", type = "application/pdf", owner: Name = who) => {
  const path = `${aurora}/${uid[owner]}/${randomUUID()}.${ext}`;
  return { path, error: (await db[who].storage.from("documents").upload(path, ext === "webp" ? webp : Buffer.from("%PDF-1.7 teste"), { contentType: type })).error };
};
const reads = async (who: Name, path: string) => (await db[who].storage.from("documents").download(path)).data !== null;

beforeAll(async () => {
  await resetData();
  await Promise.all((Object.keys(E) as Name[]).map(async (k) => {
    db[k] = await activate(E[k]);
    await db[k].rpc("save_my_profile", { p_display_name: k[0].toUpperCase() + k.slice(1), p_nickname: null, p_bio: null });
    uid[k] = await id("public.users", "email", E[k]);
  }));
  aurora = await id("public.organizations", "slug", "grupo-aurora");
  for (const [k, name] of [["aurora", "Aurora Alimentos"], ["vertice", "Vértice Logística"], ["nativa", "Nativa Tecnologia"], ["boreal", "Boreal Energia"]] as const) company[k] = await id("public.companies", "name", name);
  await sql("insert into public.user_roles (org_id, user_id, role_id, company_id) select $1, $2, id, $3 from public.roles where org_id is null and key = 'curador'", [aurora, uid.bruno, company.aurora]);
}, 60_000);
beforeEach(() => sql("delete from private.action_log"));

describe("superfície", () => {
  const TABLES = ["questions", "answers", "answer_supports", "question_revisions", "question_files", "knowledge_articles", "article_versions", "workflow_history"];
  test("visitante não lê nem executa, e ninguém escreve direto", async () => {
    for (const t of TABLES) {
      expect((await anon().from(t).select("*")).error, t).not.toBeNull();
      expect((await db.caio.from(t).insert({ org_id: aurora })).error?.code, t).toBe("42501");
      expect((await db.caio.from(t).update({ org_id: aurora }).eq("org_id", aurora)).error?.code, t).toBe("42501");
      expect((await db.caio.from(t).delete().eq("org_id", aurora)).error?.code, t).toBe("42501");
    }
    for (const f of ["list_questions", "search_articles"]) expect((await anon().rpc(f)).error, f).not.toBeNull();
  });
  test("nada atravessa entre organizações", async () => {
    const { q, a, k } = await solved();
    expect(await question("otavio", q)).toBeNull();
    expect(await article("otavio", k)).toBeNull();
    expect(await list("otavio")).toEqual([]);
    expect(await search("otavio")).toEqual([]);
    expect(ok(await db.otavio.rpc("similar_knowledge", { p_text: "conferir duas planilhas" }))).toEqual([]);
    for (const t of TABLES) expect((await db.otavio.from(t).select("*")).data, t).toEqual([]);
    expect(code(await reply("otavio", q))).toBe("NOT_FOUND");
    expect(code(await reopen("otavio", q))).toBe("NOT_FOUND");
    expect(code(await state("otavio", k, "archived"))).toBe("NOT_FOUND");
    expect(code(await db.otavio.rpc("support_answer", { p_id: a, p_support: true }))).toBe("NOT_FOUND");
    expect(code(await db.otavio.rpc("create_question", fields({ p_about_company: company.aurora })))).toContain("foreign key");
    expect(code(await db.caio.rpc("create_question", fields({ p_assignee: uid.otavio })))).not.toBeNull();
  });
});

describe("dúvidas e respostas", () => {
  test("primeira resposta de um colega abre a discussão; complementos ficam em um nível", async () => {
    const q = await ask("caio");
    await answer("caio", q, "Já tentei com filtro");
    expect((await question("caio", q))!.stage).toBe("open");
    const a = await answer("livia", q), c = await answer("rafael", q, "E com Power Query", { p_parent: a }), d = await answer("caio", q, "Boa!", { p_parent: c });
    const v = (await question("marina", q))!;
    expect([v.stage, v.answers]).toEqual(["discussing", 2]);
    expect(v.replies.find((r) => r.id === d)!.parent_id).toBe(a);
  });
  test("repetir o envio não duplica", async () => {
    const f = fields();
    const [x, y] = [ok(await db.caio.rpc("create_question", f)), ok(await db.caio.rpc("create_question", f))];
    expect(x).toBe(y);
    const r = { p_request: randomUUID() };
    expect(await answer("livia", x, "Oi!", r)).toBe(await answer("livia", x, "Oi!", r));
  });
  test("audiência vale para dúvida, respostas, busca e leitura direta", async () => {
    const q = await ask("caio", { p_audience: "company", p_title: "Qual doca usar na sexta-feira?" });
    await answer("livia", q);
    expect(await question("livia", q)).not.toBeNull();
    for (const who of ["rafael", "helena", "bruno"] as Name[]) {
      expect(await question(who, q), who).toBeNull();
      expect(await list(who, { p_query: "doca sexta" }), who).toEqual([]);
      expect((await db[who].from("questions").select("id").eq("id", q)).data, who).toEqual([]);
      expect((await db[who].from("answers").select("id").eq("question_id", q)).data, who).toEqual([]);
      expect(code(await reply(who, q)), who).toBe("NOT_FOUND");
    }
    for (const a of ["community", "only_me"]) expect((await db.caio.rpc("create_question", fields({ p_audience: a }))).error, a).not.toBeNull();
  });
  test("responsável precisa alcançar a dúvida, e pode conduzi-la", async () => {
    expect(code(await db.caio.rpc("create_question", fields({ p_audience: "company", p_assignee: uid.rafael })))).toBe("ASSIGNEE_OUTSIDE");
    const q = await ask("caio", { p_assignee: uid.rafael }), a = await answer("livia", q);
    expect(code(await db.marina.rpc("assign_question", { p_id: q, p_user: uid.marina }))).toBe("FORBIDDEN");
    expect(ok<Page<Question>>(await db.rafael.rpc("list_questions", { p_view: "assigned" })).items.map((x) => x.id)).toEqual([q]);
    ok(await db.rafael.rpc("set_question_stage", { p_id: q, p_stage: "in_review", p_note: null }));
    ok(await accept("rafael", q, a));
    expect((await question("caio", q))!.history.map((h) => h.to)).toEqual(["solved", "in_review", "discussing", "open"]);
  });
  test("público não muda depois que colegas respondem, e a edição guarda o texto anterior", async () => {
    const q = await ask("caio", { p_audience: "company" });
    const edit = (over = {}) => { const f = Object.entries(fields({ p_audience: "company", ...over })).filter(([k]) => !["p_request", "p_assignee", "p_files"].includes(k));
      return db.caio.rpc("edit_question", { p_id: q, ...Object.fromEntries(f) }); };
    await answer("livia", q);
    expect(code(await edit({ p_audience: "organization" }))).toBe("QUESTION_AUDIENCE");
    ok(await edit({ p_title: "Como conferir três planilhas?" }));
    expect((await sql<{ content: { title: string } }>("select content from public.question_revisions where question_id = $1", [q]))[0].content.title).toBe("Como conferir duas planilhas?");
    expect(code(await db.caio.rpc("delete_question", { p_id: q }))).toBe("QUESTION_ANSWERED");
  });
  test("apoio não se repete nem vale para si", async () => {
    const q = await ask("caio"), a = await answer("livia", q);
    for (let i = 0; i < 2; i++) ok(await db.caio.rpc("support_answer", { p_id: a, p_support: true }));
    expect((await question("caio", q))!.replies[0].supports).toBe(1);
    expect(code(await db.livia.rpc("support_answer", { p_id: a, p_support: true }))).toBe("INVALID_INPUT");
  });
  test("bloqueio esconde perguntas e respostas nos dois sentidos", async () => {
    const q = await ask("caio"), other = await ask("rafael");
    await answer("marina", q); await answer("marina", other);
    ok(await db.marina.rpc("block_user", { p_user: uid.caio, p_block: true }));
    expect(await question("marina", q)).toBeNull();
    expect((await question("caio", other))!.replies).toEqual([]);
    ok(await db.marina.rpc("block_user", { p_user: uid.caio, p_block: false }));
  });
});

describe("AC12 · solução aceita", () => {
  test("só autor, responsável ou curador com alcance aceita", async () => {
    const q = await ask("caio"), a = await answer("livia", q);
    for (const who of ["livia", "rafael", "marina", "bruno"] as Name[]) expect(code(await accept(who, q, a)), who).toBe("FORBIDDEN");
    ok(await accept("helena", q, a));
    const mine = await ask("marina"), b = await answer("livia", mine);
    ok(await accept("bruno", mine, b));
  });
  test("a resposta precisa ser da própria dúvida, e não um complemento", async () => {
    const q = await ask("caio"), other = await ask("caio"), a = await answer("livia", other), b = await answer("livia", q);
    const c = await answer("rafael", q, "Complemento", { p_parent: b });
    expect(code(await accept("caio", q, a))).toBe("NOT_FOUND");
    expect(code(await accept("caio", q, c))).toBe("NOT_FOUND");
    await expect(sql("update public.questions set stage = 'solved', accepted_answer_id = $2 where id = $1", [q, a])).rejects.toThrow("questions_accepted_fkey");
  });
  test("solução validada não é alterada, trocada nem apagada", async () => {
    const q = await ask("caio"), a = await answer("livia", q), b = await answer("rafael", q);
    ok(await accept("caio", q, a));
    expect(code(await db.livia.rpc("edit_answer", { p_id: a, p_body: "Outra coisa" }))).toBe("ANSWER_LOCKED");
    expect(code(await db.livia.rpc("delete_answer", { p_id: a }))).toBe("ANSWER_LOCKED");
    expect(code(await accept("caio", q, b))).toBe("INVALID_STATE");
    expect(code(await reopen("livia", q))).toBe("FORBIDDEN");
  });
  test("reabrir exige motivo e fica no histórico", async () => {
    const { q } = await solved();
    expect(code(await reopen("caio", q, " oi "))).toBe("REASON_REQUIRED");
    ok(await reopen("caio", q));
    const v = (await question("livia", q))!;
    expect([v.stage, v.replies.some((r) => r.accepted)]).toEqual(["discussing", false]);
    expect(v.history[0]).toMatchObject({ from: "solved", to: "discussing", note: "Parou de funcionar" });
  });
  test("dois aceites ao mesmo tempo: vale um só, com um artigo", async () => {
    const q = await ask("caio"), [a, b] = [await answer("livia", q), await answer("rafael", q)];
    const r = await Promise.all([accept("caio", q, a), accept("helena", q, b), accept("caio", q, b)]);
    expect(r.map(code).sort()).toEqual(["INVALID_STATE", "INVALID_STATE", null]);
    expect(await sql("select 1 from public.knowledge_articles where question_id = $1", [q])).toHaveLength(1);
  });
  test("arquivada não recebe resposta; volta ao reabrir", async () => {
    const q = await ask("caio");
    ok(await db.caio.rpc("set_question_stage", { p_id: q, p_stage: "archived", p_note: null }));
    expect(code(await reply("livia", q))).toBe("INVALID_STATE");
    for (const s of ["solved", "open", "discussing"]) expect(code(await db.caio.rpc("set_question_stage", { p_id: q, p_stage: s, p_note: null })), s).toBe("INVALID_STATE");
    ok(await reopen("caio", q));
    expect((await question("caio", q))!.stage).toBe("open");
  });
});

describe("AC13 · base de conhecimento", () => {
  test("publica com autoria, envolvidos, versão e fonte", async () => {
    const q = await ask("caio"), a = await answer("livia", q, "Use PROCX nas duas colunas");
    await answer("rafael", q, "Funciona também no Power BI", { p_parent: a });
    const k = ok(await accept("caio", q, a));
    const v = (await article("marina", k))!;
    expect(v).toMatchObject({ title: "Como conferir duas planilhas?", solution: "Use PROCX nas duas colunas", version: 1, state: "current", author: { name: "Livia" }, question: { id: q }, can_curate: false });
    expect(v.people.map((p) => p.name).sort()).toEqual(["Caio", "Rafael"]);
  });
  test("nunca alcança mais gente do que a dúvida, nem para quem cura", async () => {
    const { k } = await solved({ p_audience: "department", p_title: "Escala da doca nos feriados" });
    expect(await article("livia", k)).not.toBeNull();
    for (const who of ["helena", "bruno", "rafael", "marina"] as Name[]) {
      expect(await article(who, k), who).toBeNull();
      expect(await search(who, { p_query: "escala doca" }), who).toEqual([]);
      expect(ok(await db[who].rpc("similar_knowledge", { p_text: "escala doca" })), who).toEqual([]);
      expect((await db[who].from("knowledge_articles").select("id").eq("id", k)).data, who).toEqual([]);
      expect(code(await db[who].rpc("save_article", manual({ p_id: k, p_version: 1 }))), who).toBe("NOT_FOUND");
    }
    await expect(sql("update public.knowledge_articles set audience = 'organization' where id = $1", [k])).rejects.toThrow("check constraint");
  });
  test("segue a dúvida que sai do ar", async () => {
    const { q, k } = await solved();
    await sql("update public.questions set status = 'removed' where id = $1", [q]);
    expect(await article("livia", k)).toBeNull();
    expect(await search("livia")).not.toContain(k);
  });
  test("reabertura sinaliza, e nova solução gera nova versão", async () => {
    const { q, k } = await solved();
    ok(await reopen("caio", q));
    expect((await article("marina", k))!.state).toBe("review");
    expect(code(await state("helena", k, "current"))).toBe("SOURCE_OPEN");
    ok(await db.helena.rpc("save_article", manual({ p_id: k, p_version: 1 })));
    expect((await article("marina", k))!.state).toBe("review");
    const b = await answer("rafael", q, "Use Power Query");
    expect(ok(await accept("caio", q, b))).toBe(k);
    expect(await article("marina", k)).toMatchObject({ state: "current", version: 3, solution: "Use Power Query", author: { name: "Rafael" } });
  });
  test("a mesma resposta corrigida depois de reabrir pode voltar à base", async () => {
    const { q, a, k } = await solved();
    ok(await reopen("caio", q));
    ok(await db.livia.rpc("edit_answer", { p_id: a, p_body: "Use PROCX com a coluna de código" }));
    ok(await accept("caio", q, a, false));
    expect((await question("caio", q))!.article).toMatchObject({ state: "review", fresh: false });
    expect(ok(await db.caio.rpc("publish_article", { p_question: q }))).toBe(k);
    expect((await article("caio", k))!.solution).toContain("código");
    expect(code(await db.caio.rpc("publish_article", { p_question: q }))).toBe("INVALID_STATE");
  });
  test("curadoria respeita o escopo e não perde edição de outra pessoa", async () => {
    const { k } = await solved({}, "marina");
    for (const who of ["marina", "livia", "rafael"] as Name[]) {
      expect(code(await state(who, k, "outdated")), who).toBe("FORBIDDEN");
      expect(code(await db[who].rpc("save_article", manual())), who).toBe("FORBIDDEN");
    }
    const other = await solved();
    expect(code(await state("bruno", other.k, "outdated"))).toBe("FORBIDDEN");
    expect(code(await state("bruno", k, "outdated", ""))).toBe("REASON_REQUIRED");
    ok(await state("bruno", k, "outdated"));
    const edits = await Promise.all([1, 2].map((n) => db.bruno.rpc("save_article", manual({ p_id: k, p_version: 1, p_solution: `Edição ${n}` }))));
    expect(edits.map(code).sort()).toEqual(["INVALID_STATE", null]);
    expect(await article("livia", k)).toMatchObject({ version: 2, state: "current" });
    ok(await state("bruno", k, "archived"));
    expect(await article("livia", k)).toBeNull();
    expect((await article("bruno", k))!.state).toBe("archived");
    expect(await search("bruno")).not.toContain(k);
  });
  test("artigo direto tem audiência própria e revisão vencida aparece", async () => {
    const k = ok(await db.bruno.rpc("save_article", manual({ p_audience: "company", p_title: "Abertura de chamado interno" })));
    expect(await article("marina", k)).toMatchObject({ audience: "company", question: null });
    expect(await article("caio", k)).toBeNull();
    expect(code(await db.bruno.rpc("save_article", manual({ p_next_review: "2020-01-01" })))).toBe("REVIEW_PAST");
    expect(await search("marina", { p_review: true })).not.toContain(k);
    await sql("update public.knowledge_articles set next_review_on = current_date - 1 where id = $1", [k]);
    expect(await search("marina", { p_review: true })).toContain(k);
    ok(await state("bruno", k, "current", null));
    expect((await article("marina", k))!.overdue).toBe(false);
  });
  test("conhecimento fica quando a autora sai, sem o nome dela", async () => {
    const { q, k } = await solved({}, "caio", "marina");
    await sql("update public.users set status = 'suspended' where id = $1", [uid.marina]);
    expect(await article("livia", k)).toMatchObject({ author: null, solution: "Use PROCX" });
    expect((await question("livia", q))!.replies[0].author).toBeNull();
    expect(await article("marina", k)).toBeNull();
    await sql("update public.users set status = 'active' where id = $1", [uid.marina]);
  });
});

describe("busca", () => {
  let k = "";
  beforeAll(async () => {
    k = (await solved({ p_title: "Relatório de exportações não abre", p_problem: "A tela fica em branco ao gerar as informações do mês.", p_tags: ["Relatórios"], p_category: "finance",
      p_about_company: company.nativa }, "caio", "rafael")).k;
    ok(await db.rafael.rpc("save_my_professional", { p_skills: ["Power BI"], p_items: [], p_can_help: false, p_help_topics: null, p_visibility: "organization" }));
  });
  test("acento, plural e pergunta inteira", async () => {
    for (const p_query of ["exportação", "EXPORTACOES", "informação", "relatorio", "Por que o relatório de exportação não abre no sistema?"]) expect(await search("marina", { p_query }), p_query).toContain(k);
    for (const p_query of ["empilhadeira", "relatório empilhadeira"]) expect(await search("marina", { p_query }), p_query).not.toContain(k);
    for (const p_query of ["'; drop table x; --", "a & | ! b:*", "\\ '' <->"]) await search("marina", { p_query });
  });
  test("filtros", async () => {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    for (const f of [{ p_category: "finance" }, { p_company: company.nativa }, { p_author: "rafa" }, { p_skill: "power bi" }, { p_skill: "relatorios" }, { p_from: today, p_to: today }]) expect(await search("marina", f), JSON.stringify(f)).toContain(k);
    for (const f of [{ p_category: "safety" }, { p_company: company.aurora }, { p_author: "livia" }, { p_skill: "solda" }, { p_to: "2020-01-01" }]) expect(await search("marina", f), JSON.stringify(f)).not.toContain(k);
  });
  test("habilidade reservada não é revelada pelo filtro", async () => {
    ok(await db.rafael.rpc("save_my_privacy", { p_professional: "company", p_personal: "organization", p_show_email: false }));
    expect(await search("marina", { p_skill: "power bi" })).not.toContain(k);
  });
  test("sugere o que já existe, sem repetir a dúvida que virou artigo", async () => {
    const found = ok<{ type: string; id: string }[]>(await db.marina.rpc("similar_knowledge", { p_text: "relatório de exportação em branco" }));
    expect(found.filter((x) => x.id === k)).toHaveLength(1);
    expect(found[0].type).toBe("article");
  });
  test("páginas não repetem itens", async () => {
    const all = await list("marina", { p_limit: 50 }), seen: string[] = [];
    for (let i = 0; i < all.length; i += 5) seen.push(...await list("marina", { p_limit: 5, p_offset: i }));
    expect(seen).toEqual(all);
  });
});

describe("AC23 · anexos", () => {
  test("seguem a audiência da dúvida, também pelo artigo", async () => {
    const f = await upload("caio"), g = await upload("livia", "webp", "image/webp");
    expect([f.error, g.error]).toEqual([null, null]);
    expect(await reads("livia", f.path)).toBe(false);
    const q = await ask("caio", { p_audience: "company", p_files: [{ path: f.path, name: "Modelo.pdf" }] });
    const a = await answer("livia", q, "Veja a imagem", { p_files: [{ path: g.path, name: "tela.webp", width: 8, height: 8, alt: "Tela" }] });
    const v = (await question("livia", q))!;
    expect(v.files).toMatchObject([{ name: "Modelo.pdf", mime: "application/pdf" }]);
    expect([await reads("livia", f.path), await reads("caio", g.path), await reads("rafael", f.path), await reads("otavio", f.path)]).toEqual([true, true, false, false]);
    expect((await db.rafael.rpc("get_attachment", { p_id: v.files[0].id })).data).toBeNull();
    const k = ok(await accept("caio", q, a));
    expect((await article("livia", k))!.files).toHaveLength(2);
    await db.caio.storage.from("documents").remove([f.path]);
    expect(await reads("livia", f.path)).toBe(true);
  });
  test("recusa pasta alheia, tipo fora da lista e arquivo de outra pessoa", async () => {
    expect((await upload("caio", "pdf", "application/pdf", "livia")).error).not.toBeNull();
    expect((await upload("caio", "html", "text/html")).error).not.toBeNull();
    expect((await upload("caio", "pdf", "text/html")).error).not.toBeNull();
    const f = await upload("livia");
    expect(code(await db.caio.rpc("create_question", fields({ p_files: [{ path: f.path, name: "x.pdf" }] })))).toBe("INVALID_INPUT");
  });
});

describe("AC21 · moderação", () => {
  const report = (who: Name, p_type: string, p_id: string) => db[who].rpc("report_content", { p_type, p_id, p_reason: "confidential", p_details: null });
  const decide = async (p_remove: boolean) => {
    const [r] = ok<{ id: string; evidence: string; files: { id: string }[] }[]>(await db.helena.rpc("moderation_queue", { p_open: true }));
    ok(await db.helena.rpc("decide_report", { p_id: r.id, p_remove, p_justification: "Regra interna" }));
    return r;
  };
  beforeAll(async () => { await withMfa(db.helena); });

  test("resposta aceita retirada devolve a dúvida à discussão e tira o artigo do ar", async () => {
    const { q, a, k } = await solved();
    ok(await report("rafael", "answer", a));
    expect((await decide(true)).evidence).toBe("Use PROCX");
    expect(await question("caio", q)).toMatchObject({ stage: "discussing", replies: [] });
    expect(await article("caio", k)).toBeNull();
    const b = await answer("rafael", q, "Use Power Query");
    expect(ok(await accept("caio", q, b))).toBe(k);
    expect((await article("caio", k))!.solution).toBe("Use Power Query");
  });
  test("artigo retirado não volta com a mesma resposta", async () => {
    const { q, a, k } = await solved();
    ok(await report("rafael", "article", k));
    await decide(true);
    ok(await reopen("caio", q));
    expect(ok(await accept("caio", q, a))).toBeNull();
    expect(code(await db.caio.rpc("publish_article", { p_question: q }))).toBe("ARTICLE_REMOVED");
    expect(await article("caio", k)).toBeNull();
  });
  test("dúvida denunciada: quem modera vê só o anexo denunciado, mesmo fora da audiência", async () => {
    const f = await upload("caio");
    const q = await ask("caio", { p_audience: "company", p_files: [{ path: f.path, name: "Lista.pdf" }] });
    expect(await reads("helena", f.path)).toBe(false);
    ok(await report("livia", "question", q));
    expect(await reads("helena", f.path)).toBe(true);
    const r = await decide(true);
    expect([r.evidence.includes("Lista.pdf"), r.files.length]).toEqual([true, 1]);
    expect(await question("caio", q)).toBeNull();
  });
  test("ninguém denuncia o que não vê nem a si", async () => {
    const q = await ask("caio", { p_audience: "company" });
    expect(code(await report("rafael", "question", q))).toBe("NOT_FOUND");
    expect(code(await report("caio", "question", q))).toBe("INVALID_INPUT");
  });
});

describe("AC27 · abuso e travas", () => {
  test("limite de perguntas por dia", async () => {
    for (let i = 0; i < 20; i++) await ask("livia");
    expect(code(await db.livia.rpc("create_question", fields()))).toBe("TOO_MANY");
  });
  test("resposta espera a decisão em andamento sobre a dúvida", async () => {
    const q = await ask("caio"), lock = new Client({ connectionString: DB_URL });
    await lock.connect();
    await lock.query("begin"); await lock.query("update public.questions set stage = 'archived' where id = $1", [q]);
    const late = reply("livia", q);
    await new Promise((r) => setTimeout(r, 300));
    await lock.query("commit"); await lock.end();
    expect(code(await late)).toBe("INVALID_STATE");
  });
});
