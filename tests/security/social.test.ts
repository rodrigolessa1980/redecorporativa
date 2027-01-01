import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { beforeAll, describe, expect, test } from "vitest";
import { activate, anon, type Db, id, resetData, sql, withMfa } from "../helpers/local";

// Sessões reais de colaboradores. Nenhuma asserção de acesso usa service role.
const E = {
  helena: "helena.prado@aurora.example", marina: "marina.lopes@aurora.example", bruno: "bruno.sales@aurora.example",
  caio: "caio.nunes@vertice.example", livia: "livia.ramos@vertice.example", rafael: "rafael.kim@nativa.example",
  otavio: "otavio.reis@boreal.example",
};
type Name = keyof typeof E;
const db = {} as Record<Name, Db>;
const uid = {} as Record<Name, string>;
const org = { aurora: "", boreal: "" };
type Res = { data: unknown; error: { message: string; code?: string } | null };
const code = (r: { error: { message: string } | null }) => r.error?.message ?? null;
const ok = <T = string>(r: Res): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };

const TABLES = ["skills", "interests", "user_skills", "user_interests", "profile_items", "privacy_settings", "follows", "blocks",
  "communities", "community_members", "posts", "post_revisions", "post_media", "comments", "reactions", "comment_reactions", "saved_posts", "reports"];

type Post = { id: string; body: string; created_at: string; shared: Post | null; is_share: boolean; comments: number; reactions: Record<string, number>; my_reaction: string | null };
type Feed = { posts: Post[]; next: { at: string; id: string } | null };

const post = async (who: Name, body: string, over: Record<string, unknown> = {}) =>
  ok(await db[who].rpc("create_post", { p_request: randomUUID(), p_space: "personal", p_kind: "post", p_body: body, p_audience: "organization", ...over }));
const sees = async (who: Name, postId: string) => (await db[who].rpc("get_post", { p_id: postId })).data !== null;
const community = async (who: Name, name: string, members_only = false) => ok(await db[who].rpc("save_community", {
  p_id: null, p_name: name, p_description: "Uma comunidade criada nos testes", p_rules: null, p_category: "sport", p_members_only: members_only }));
const people = async (who: Name, query: string, over = {}) =>
  (ok<{ people: { name: string; skills: string[]; interests: unknown[] }[] }>(await db[who].rpc("search_people", { p_query: query, ...over }))).people;
const image = (await sharp({ create: { width: 8, height: 8, channels: 3, background: "#0af" } }).webp().toBuffer());
const upload = async (who: Name, bucket: string, path?: string) => {
  const name = path ?? `${who === "otavio" ? org.boreal : org.aurora}/${uid[who]}/${randomUUID()}.webp`;
  const r = await db[who].storage.from(bucket).upload(name, image, { contentType: "image/webp" });
  return { name, error: r.error };
};
const reads = async (who: Name, bucket: string, path: string) => (await db[who].storage.from(bucket).download(path)).data !== null;

beforeAll(async () => {
  await resetData();
  await Promise.all((Object.keys(E) as Name[]).map(async (k) => {
    db[k] = await activate(E[k]);
    await db[k].rpc("save_my_profile", { p_display_name: k[0].toUpperCase() + k.slice(1), p_nickname: null, p_bio: null });
    uid[k] = await id("public.users", "email", E[k]);
  }));
  org.aurora = await id("public.organizations", "slug", "grupo-aurora");
  org.boreal = await id("public.organizations", "slug", "grupo-boreal");
}, 60_000);

describe("superfície", () => {
  test("visitante não lê tabela nem executa função", async () => {
    for (const t of TABLES) expect((await anon().from(t).select("*")).error, t).not.toBeNull();
    for (const f of ["feed", "suggestions", "search_people", "my_profile"]) expect((await anon().rpc(f)).error, f).not.toBeNull();
  });
  test("nenhuma tabela aceita escrita direta", async () => {
    for (const t of TABLES) {
      expect((await db.caio.from(t).insert({ org_id: org.aurora })).error?.code, t).toBe("42501");
      expect((await db.caio.from(t).delete().eq("org_id", org.aurora)).error?.code, t).toBe("42501");
    }
  });
  test("tabelas e visões internas não são lidas por colaboradores", async () => {
    expect(await sql(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'private' and c.relkind in ('r', 'v', 'm') and (has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select'))`)).toEqual([]);
  });
  test("funções internas não são chamadas de fora", async () => {
    const open = await sql<{ f: string }>(`select p.proname f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute') order by 1`);
    expect(open.map((r) => r.f)).toEqual(["can_delete_document", "can_delete_file", "can_open_answer_id", "can_open_article_id", "can_open_event_id",
      "can_open_question_id", "can_read_document", "can_read_file", "can_view_comment_id", "can_view_post_id", "can_write_document", "can_write_file",
      "current_member", "current_org", "has_permission", "permitted_companies"]);
    expect(await sql(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`)).toEqual([]);
  });
});

describe("AC07 e AC18 · perfil, privacidade e diretório", () => {
  beforeAll(async () => {
    ok(await db.rafael.rpc("save_my_professional", { p_skills: ["Power BI", "power bi", "Logística"], p_can_help: true, p_help_topics: "Painéis",
      p_items: [{ kind: "certification", title: "Análise de dados", place: "Escola Fictícia", year: 2024 }], p_visibility: "organization" }));
    ok(await db.rafael.rpc("save_my_personal", { p_interests: { sport: ["Corrida"], game: ["Xadrez"] }, p_visibility: "connections" }));
  });

  test("busca por pergunta, sem acento e entre empresas", async () => {
    for (const q of ["Quem sabe Power BI?", "logistica", "quem possui experiência com logística?", "analise de dados"]) {
      expect((await people("caio", q)).map((p) => p.name), q).toContain("Rafael");
    }
    expect((await people("caio", "Power BI"))[0].skills).toEqual(["Logística", "Power BI"]);
    expect((await people("caio", "", { p_can_help: true })).map((p) => p.name)).toEqual(["Rafael"]);
  });

  test("dado reservado não aparece no perfil, na busca nem nas sugestões de nome", async () => {
    expect(ok<{ personal: unknown }>(await db.caio.rpc("get_profile", { p_user: uid.rafael })).personal).toBeNull();
    expect(await people("caio", "xadrez")).toEqual([]);
    expect(JSON.stringify(ok(await db.caio.rpc("tag_suggestions")))).not.toContain("Xadrez");
    expect((await db.caio.from("interests").select("*")).data).toEqual([]);
    expect((await db.caio.from("profiles").select("*")).data).toHaveLength(1);
  });

  test("conexão exige que as duas pessoas se sigam", async () => {
    ok(await db.caio.rpc("follow_user", { p_user: uid.rafael, p_follow: true }));
    expect(await people("caio", "xadrez")).toEqual([]);
    ok(await db.rafael.rpc("follow_user", { p_user: uid.caio, p_follow: true }));
    expect((await people("caio", "xadrez")).map((p) => p.name)).toEqual(["Rafael"]);
    ok(await db.rafael.rpc("follow_user", { p_user: uid.caio, p_follow: false }));
    expect(await people("caio", "xadrez")).toEqual([]);
  });

  test("e-mail só aparece se a pessoa quiser, e matrícula nunca", async () => {
    const view = () => db.caio.rpc("get_profile", { p_user: uid.rafael });
    expect(ok<{ email: string | null }>(await view()).email).toBeNull();
    ok(await db.rafael.rpc("save_my_privacy", { p_professional: "organization", p_personal: "connections", p_show_email: true }));
    const shown = ok<{ email: string }>(await view());
    expect(shown.email).toBe(E.rafael);
    expect(JSON.stringify(shown)).not.toContain("3001");
  });

  test("paginação do diretório não repete nem pula ninguém", async () => {
    const names: string[] = [];
    type Next = { name: string; id: string } | null;
    let next = null as Next;
    do {
      const r: { people: { name: string }[]; next: Next } = ok(await db.caio.rpc("search_people", { p_limit: 2, p_after: next?.name ?? null, p_after_id: next?.id ?? null }));
      names.push(...r.people.map((p) => p.name)); next = r.next;
    } while (next);
    expect(names).toEqual(["Bruno", "Caio", "Helena", "Livia", "Marina", "Rafael"]);
  });
});

describe("AC05 · isolamento entre organizações", () => {
  test("nada atravessa, nem com IDs forjados", async () => {
    const p = await post("caio", "Segredo da Aurora");
    const c = await community("caio", "Corrida Aurora");
    const o = db.otavio;
    expect(await sees("otavio", p)).toBe(false);
    expect((await o.rpc("get_community", { p_id: c })).data).toBeNull();
    expect((await o.rpc("get_profile", { p_user: uid.caio })).data).toBeNull();
    expect((await people("otavio", "")).map((x) => x.name)).toEqual(["Otavio"]);
    expect(ok<Feed>(await o.rpc("feed", { p_author: uid.caio })).posts).toEqual([]);
    expect(ok(await o.rpc("list_communities"))).toEqual([]);
    for (const [f, a] of [["join_community", { p_community: c }], ["react", { p_post: p, p_kind: "like" }], ["save_post", { p_post: p, p_save: true }],
      ["add_comment", { p_post: p, p_parent: null, p_body: "oi" }], ["follow_user", { p_user: uid.caio, p_follow: true }], ["block_user", { p_user: uid.caio, p_block: true }],
      ["report_content", { p_type: "post", p_id: p, p_reason: "spam", p_details: null }]] as const) {
      expect(code(await o.rpc(f, a)), f).toBe("NOT_FOUND");
    }
    for (const t of TABLES) expect((await o.from(t).select("org_id").eq("org_id", org.aurora)).data, t).toEqual([]);
  });
});

describe("AC06 · audiência das publicações", () => {
  test.each([
    ["only_me", []],
    ["department", ["livia"]],
    ["branch", ["livia"]],
    ["company", ["livia"]],
    ["organization", ["livia", "helena", "rafael"]],
  ] as [string, Name[]][])("%s", async (audience, allowed) => {
    const p = await post("caio", `Para ${audience}`, { p_audience: audience });
    expect(await sees("caio", p)).toBe(true);
    for (const who of ["livia", "helena", "rafael"] as Name[]) {
      expect(await sees(who, p), who).toBe(allowed.includes(who));
      expect(ok<Feed>(await db[who].rpc("feed", {})).posts.some((x) => x.id === p), who).toBe(allowed.includes(who));
      expect((await db[who].from("posts").select("id").eq("id", p)).data, who).toHaveLength(allowed.includes(who) ? 1 : 0);
    }
  });

  test("mudar de setor não abre o que foi publicado antes", async () => {
    const p = await post("caio", "Só meu setor", { p_audience: "company" });
    await sql("update public.employee_roster set company_id = (select company_id from public.employee_roster where work_email = $2), branch_id = null, department_id = null where work_email = $1", [E.caio, E.rafael]);
    expect(await sees("rafael", p)).toBe(false);
    expect(await sees("livia", p)).toBe(true);
    await sql(`update public.employee_roster r set company_id = l.company_id, branch_id = l.branch_id, department_id = l.department_id
      from public.employee_roster l where r.work_email = $1 and l.work_email = $2`, [E.caio, E.livia]);
  });

  test("comentários, reações e favoritos seguem a publicação", async () => {
    const p = await post("caio", "Restrita", { p_audience: "company" });
    const c = ok<{ id: string }>(await db.livia.rpc("add_comment", { p_post: p, p_parent: null, p_body: "Boa" }));
    expect(ok(await db.rafael.rpc("post_comments", { p_post: p }))).toEqual([]);
    expect((await db.rafael.from("comments").select("id").eq("id", c.id)).data).toEqual([]);
    expect(code(await db.rafael.rpc("like_comment", { p_id: c.id, p_like: true }))).toBe("NOT_FOUND");
    ok(await db.livia.rpc("save_post", { p_post: p, p_save: true }));
    ok(await db.caio.rpc("set_post_status", { p_id: p, p_status: "hidden" }));
    expect(ok<Feed>(await db.livia.rpc("feed", { p_saved: true })).posts).toEqual([]);
    expect(ok(await db.livia.rpc("post_comments", { p_post: p }))).toEqual([]);
  });

  test("só o autor edita, guarda ou exclui, e a edição deixa histórico", async () => {
    const p = await post("caio", "Primeira versão");
    for (const [f, a] of [["edit_post", { p_body: "x", p_audience: "organization" }], ["set_post_status", { p_status: "deleted" }]] as const) {
      expect(code(await db.livia.rpc(f, { p_id: p, ...a }))).toBe("NOT_FOUND");
    }
    ok(await db.caio.rpc("edit_post", { p_id: p, p_body: "Segunda versão", p_audience: "organization" }));
    expect((await db.caio.from("post_revisions").select("body").eq("post_id", p)).data).toEqual([{ body: "Primeira versão" }]);
    expect((await db.livia.from("post_revisions").select("body").eq("post_id", p)).data).toEqual([]);
    expect(code(await db.caio.rpc("set_post_status", { p_id: p, p_status: "removed" }))).toBe("INVALID_INPUT");
    ok(await db.caio.rpc("set_post_status", { p_id: p, p_status: "deleted" }));
    expect(await sees("caio", p)).toBe(false);
  });
});

describe("AC09 e AC10 · feed, interações e compartilhamento", () => {
  test("cursor sem repetição, mesmo com publicação nova no meio", async () => {
    const mine: string[] = [];
    for (let i = 0; i < 5; i++) mine.unshift(await post("bruno", `Item ${i}`, { p_space: i % 2 ? "professional" : "personal" }));
    const seen: string[] = [];
    let next: Feed["next"] = null;
    do {
      const f: Feed = ok(await db.livia.rpc("feed", { p_author: uid.bruno, p_limit: 2, p_before: next?.at ?? null, p_before_id: next?.id ?? null }));
      seen.push(...f.posts.map((p) => p.id)); next = f.next;
      if (seen.length === 2) await post("bruno", "Chegou agora");
    } while (next);
    expect(seen).toEqual(mine);
    const pro = ok<Feed>(await db.livia.rpc("feed", { p_author: uid.bruno, p_space: "professional" }));
    expect(pro.posts.map((p) => p.body)).toEqual(["Item 3", "Item 1"]);
  });

  test("repetir o mesmo envio não publica duas vezes", async () => {
    const args = { p_request: randomUUID(), p_space: "personal", p_kind: "post", p_body: "Clique duplo", p_audience: "organization" };
    const ids = await Promise.all([1, 2, 3].map(() => db.bruno.rpc("create_post", args)));
    expect(new Set(ids.map((r) => ok(r))).size).toBe(1);
  });

  test("uma reação por pessoa, inclusive ao mesmo tempo", async () => {
    const p = await post("caio", "Reaja");
    await Promise.all(["like", "love", "celebrate", "like"].map((k) => db.livia.rpc("react", { p_post: p, p_kind: k })));
    ok(await db.livia.rpc("react", { p_post: p, p_kind: "support" }));
    const seen = ok<Post>(await db.livia.rpc("get_post", { p_id: p }));
    expect(seen.reactions).toEqual({ support: 1 });
    expect(seen.my_reaction).toBe("support");
    // Quem reagiu não é exposto a terceiros.
    expect((await db.caio.from("reactions").select("user_id").eq("post_id", p)).data).toEqual([]);
  });

  test("compartilhar não amplia a audiência e acompanha o original", async () => {
    const original = await post("caio", "Conteúdo da empresa", { p_audience: "company" });
    const share = await post("livia", "Vejam", { p_shared: original });
    expect(ok<Post>(await db.livia.rpc("get_post", { p_id: share })).shared?.body).toBe("Conteúdo da empresa");
    const outside = ok<Post>(await db.rafael.rpc("get_post", { p_id: share }));
    expect(outside).toMatchObject({ body: "Vejam", is_share: true, shared: null });
    expect(JSON.stringify(outside)).not.toContain("Conteúdo da empresa");
    expect((await db.rafael.rpc("create_post", { p_request: randomUUID(), p_space: "personal", p_kind: "post", p_body: "", p_audience: "organization", p_shared: original })).error).not.toBeNull();
    ok(await db.caio.rpc("set_post_status", { p_id: original, p_status: "hidden" }));
    expect(ok<Post>(await db.livia.rpc("get_post", { p_id: share })).shared).toBeNull();
  });

  test("resposta precisa ser da mesma publicação", async () => {
    const [a, b] = [await post("caio", "A"), await post("caio", "B")];
    const c = ok<{ id: string }>(await db.livia.rpc("add_comment", { p_post: a, p_parent: null, p_body: "em A" }));
    expect(code(await db.livia.rpc("add_comment", { p_post: b, p_parent: c.id, p_body: "em B" }))).toBe("NOT_FOUND");
    const r = ok<{ id: string }>(await db.caio.rpc("add_comment", { p_post: a, p_parent: c.id, p_body: "resposta" }));
    const rr = ok<{ parent_id: string }>(await db.livia.rpc("add_comment", { p_post: a, p_parent: r.id, p_body: "tréplica" }));
    expect(rr.parent_id).toBe(c.id);
    expect(code(await db.caio.rpc("delete_comment", { p_id: c.id }))).toBe("NOT_FOUND");
    ok(await db.livia.rpc("delete_comment", { p_id: c.id }));
    expect(ok(await db.caio.rpc("post_comments", { p_post: a }))).toEqual([]);
    expect(ok<Post>(await db.caio.rpc("get_post", { p_id: a })).comments).toBe(0);
  });

  test("bloqueio vale nos dois sentidos", async () => {
    const p = await post("helena", "Da Helena"), q = await post("marina", "Da Marina");
    ok(await db.marina.rpc("follow_user", { p_user: uid.helena, p_follow: true }));
    ok(await db.helena.rpc("block_user", { p_user: uid.marina, p_block: true }));
    expect(await sees("marina", p)).toBe(false);
    expect(await sees("helena", q)).toBe(false);
    expect((await db.marina.rpc("get_profile", { p_user: uid.helena })).data).toBeNull();
    expect((await people("marina", "helena"))).toEqual([]);
    expect(code(await db.marina.rpc("follow_user", { p_user: uid.helena, p_follow: true }))).toBe("NOT_FOUND");
    expect((await db.marina.from("blocks").select("*")).data).toEqual([]);
    expect((await db.marina.from("follows").select("*")).data).toEqual([]);
    const shared = await post("bruno", "Todos veem");
    ok(await db.helena.rpc("add_comment", { p_post: shared, p_parent: null, p_body: "oi" }));
    expect(ok(await db.marina.rpc("post_comments", { p_post: shared }))).toEqual([]);
    ok(await db.helena.rpc("block_user", { p_user: uid.marina, p_block: false }));
    expect(await sees("marina", p)).toBe(true);
  });
});

describe("AC11 · comunidades", () => {
  test("entrada livre; conteúdo só para participantes quando configurado", async () => {
    const c = await community("caio", "Trilhas", true);
    const p = await post("caio", "Encontro domingo", { p_community: c });
    expect(await sees("rafael", p)).toBe(false);
    expect(ok<Feed>(await db.rafael.rpc("feed", { p_community: c })).posts).toEqual([]);
    expect(code(await db.rafael.rpc("create_post", { p_request: randomUUID(), p_space: "personal", p_kind: "post", p_body: "oi", p_audience: "organization", p_community: c }))).toBe("FORBIDDEN");
    await Promise.all([1, 2].map(() => db.rafael.rpc("join_community", { p_community: c })));
    expect(await sees("rafael", p)).toBe(true);
    ok(await db.rafael.rpc("leave_community", { p_community: c }));
    expect(await sees("rafael", p)).toBe(false);
  });

  test("participante não administra, e abrir conteúdo fechado é recusado", async () => {
    const c = await community("caio", "Fechada", true);
    await post("caio", "Só para nós", { p_community: c });
    ok(await db.rafael.rpc("join_community", { p_community: c }));
    const edit = { p_id: c, p_name: "Fechada", p_description: "Uma comunidade criada nos testes", p_rules: null, p_category: "sport", p_members_only: false };
    expect(code(await db.rafael.rpc("save_community", edit))).toBe("FORBIDDEN");
    expect(code(await db.rafael.rpc("set_community_role", { p_community: c, p_user: uid.rafael, p_role: "admin" }))).toBe("FORBIDDEN");
    expect(code(await db.rafael.rpc("archive_community", { p_community: c }))).toBe("FORBIDDEN");
    expect(code(await db.caio.rpc("save_community", edit))).toBe("AUDIENCE_WIDENED");
  });

  test("nunca fica sem responsável, nem com duas saídas ao mesmo tempo", async () => {
    const c = await community("caio", "Dois responsáveis");
    expect(code(await db.caio.rpc("leave_community", { p_community: c }))).toBe("LAST_COMMUNITY_ADMIN");
    ok(await db.livia.rpc("join_community", { p_community: c }));
    ok(await db.caio.rpc("set_community_role", { p_community: c, p_user: uid.livia, p_role: "admin" }));
    const out = await Promise.all([db.caio, db.livia].map((d) => d.rpc("leave_community", { p_community: c })));
    expect(out.map(code).sort()).toEqual(["LAST_COMMUNITY_ADMIN", null].sort());
  });
});

describe("AC23 · arquivos", () => {
  test("envio só na própria pasta, só webp", async () => {
    expect((await upload("caio", "posts")).error).toBeNull();
    expect((await upload("caio", "posts", `${org.aurora}/${uid.livia}/${randomUUID()}.webp`)).error).not.toBeNull();
    expect((await upload("caio", "posts", `${org.boreal}/${uid.caio}/${randomUUID()}.webp`)).error).not.toBeNull();
    expect((await upload("caio", "posts", `${org.aurora}/${uid.caio}/foto.html`)).error).not.toBeNull();
    const svg = await db.caio.storage.from("posts").upload(`${org.aurora}/${uid.caio}/${randomUUID()}.webp`, Buffer.from("<svg/>"), { contentType: "image/svg+xml" });
    expect(svg.error).not.toBeNull();
    expect((await anon().storage.from("posts").list(org.aurora)).data ?? []).toEqual([]);
  });

  test("foto segue a audiência da publicação", async () => {
    const { name } = await upload("caio", "posts");
    expect(await reads("livia", "posts", name)).toBe(false);
    const media = [{ path: name, width: 8, height: 8, alt: "Quadrado azul" }];
    expect(code(await db.livia.rpc("create_post", { p_request: randomUUID(), p_space: "personal", p_kind: "post", p_body: "roubada", p_audience: "organization", p_media: media }))).toBe("INVALID_INPUT");
    const p = await post("caio", "", { p_audience: "company", p_media: media });
    expect(await reads("livia", "posts", name)).toBe(true);
    for (const who of ["rafael", "otavio"] as Name[]) expect(await reads(who, "posts", name), who).toBe(false);
    await db.caio.storage.from("posts").remove([name]);
    expect(await reads("caio", "posts", name)).toBe(true);
    ok(await db.caio.rpc("set_post_status", { p_id: p, p_status: "deleted" }));
    expect(await reads("livia", "posts", name)).toBe(false);
  });

  test("foto de perfil some para quem foi bloqueado", async () => {
    const { name } = await upload("livia", "avatars");
    ok(await db.livia.rpc("set_my_avatar", { p_path: name }));
    expect(code(await db.caio.rpc("set_my_avatar", { p_path: name }))).toBe("INVALID_INPUT");
    expect(await reads("caio", "avatars", name)).toBe(true);
    expect(await reads("otavio", "avatars", name)).toBe(false);
    ok(await db.livia.rpc("block_user", { p_user: uid.caio, p_block: true }));
    expect(await reads("caio", "avatars", name)).toBe(false);
    ok(await db.livia.rpc("block_user", { p_user: uid.caio, p_block: false }));
  });
});

describe("AC21 · denúncias e moderação", () => {
  let p: string;
  test("colaborador não vê a fila, nem as próprias denúncias na tabela", async () => {
    p = await post("caio", "Texto impróprio");
    ok(await db.livia.rpc("report_content", { p_type: "post", p_id: p, p_reason: "disrespect", p_details: "Ofende" }));
    ok(await db.livia.rpc("report_content", { p_type: "post", p_id: p, p_reason: "spam", p_details: null }));
    expect(code(await db.caio.rpc("moderation_queue", {}))).toBe("FORBIDDEN");
    for (const who of ["livia", "caio", "helena"] as Name[]) expect((await db[who].from("reports").select("*")).data).toEqual([]);
    ok(await db.caio.rpc("edit_post", { p_id: p, p_body: "Disfarçado", p_audience: "organization" }));
  });

  test("moderador vê a evidência original, decide com segunda etapa e justificativa", async () => {
    const queue = ok<{ id: string; evidence: string }[]>(await db.helena.rpc("moderation_queue", {}));
    expect(queue).toHaveLength(1);
    expect(queue[0].evidence).toBe("Texto impróprio");
    const decide = (j: string) => db.helena.rpc("decide_report", { p_id: queue[0].id, p_remove: true, p_justification: j });
    expect(code(await decide("Fere as regras"))).toBe("MFA_REQUIRED");
    await withMfa(db.helena);
    expect(code(await decide(" "))).toBe("REASON_REQUIRED");
    ok(await decide("Fere as regras"));
    expect(await sees("livia", p)).toBe(false);
    expect(await sees("caio", p)).toBe(false);
    expect(code(await db.caio.rpc("set_post_status", { p_id: p, p_status: "published" }))).toBe("NOT_FOUND");
    expect(await sql("select 1 from public.audit_logs where action = 'content.removed' and target_id = $1", [p])).toHaveLength(1);
  });

  test("moderador de uma empresa não alcança outra nem o próprio caso", async () => {
    const vertice = await id("public.companies", "name", "Vértice Logística");
    ok(await db.helena.rpc("assign_role", { p_user: uid.marina, p_role: await id("public.roles", "key", "moderador"), p_company: vertice }));
    const inside = await post("caio", "Na Vértice"), outside = await post("rafael", "Na Nativa"), own = await post("marina", "Da moderadora");
    for (const x of [inside, outside, own]) ok(await db.livia.rpc("report_content", { p_type: "post", p_id: x, p_reason: "spam", p_details: null }));
    const queue = ok<{ target_id: string }[]>(await db.marina.rpc("moderation_queue", {}));
    expect(queue.map((q) => q.target_id)).toEqual([inside]);
  });
});

describe("AC04 · desligamento", () => {
  test("conteúdo, arquivo e comunidade reagem na hora", async () => {
    const c = await community("livia", "Herança"), alone = await community("livia", "Sozinha");
    ok(await db.rafael.rpc("join_community", { p_community: c }));
    const p = await post("livia", "Antes de sair");
    const avatar = (await sql<{ avatar_path: string }>("select avatar_path from public.profiles where user_id = $1", [uid.livia]))[0].avatar_path;
    ok(await db.helena.rpc("admin_set_membership", { p_user: uid.livia, p_status: "suspended", p_reason: "Teste de suspensão" }));
    expect((await db.livia.rpc("feed", {})).error).not.toBeNull();
    expect(await reads("livia", "avatars", avatar)).toBe(false);
    expect((await upload("livia", "posts")).error).not.toBeNull();
    expect(await sees("rafael", p)).toBe(false);
    expect((await people("rafael", "livia"))).toEqual([]);
    expect(ok<{ role: string }>(await db.rafael.rpc("get_community", { p_id: c })).role).toBe("admin");
    expect((await db.rafael.rpc("get_community", { p_id: alone })).data).toBeNull();
    ok(await db.helena.rpc("admin_set_membership", { p_user: uid.livia, p_status: "active", p_reason: "Fim do teste" }));
    expect(await sees("rafael", p)).toBe(true);
  });
});

test("limite por pessoa contra automação", async () => {
  const results = [];
  for (let i = 0; i < 35; i++) results.push(code(await db.rafael.rpc("create_post", { p_request: randomUUID(), p_space: "personal", p_kind: "post", p_body: `n${i}`, p_audience: "only_me" })));
  expect(results.at(-1)).toBe("TOO_MANY");
});
