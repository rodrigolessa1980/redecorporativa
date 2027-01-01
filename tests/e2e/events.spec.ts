import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import sharp from "sharp";
import { onboard } from "../helpers/browser";
import { id, resetData, sql } from "../helpers/local";

test.describe.configure({ mode: "serial" });

const contexts: BrowserContext[] = [];
let helena: Page, caio: Page;
const problems: string[] = [];
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const answer = (p: Page) => p.getByRole("group", { name: "Sua resposta" });

test.beforeAll(async ({ browser }) => {
  await resetData();
  for (let i = 0; i < 2; i++) contexts.push(await browser.newContext());
  [helena, caio] = await Promise.all(contexts.map((c) => c.newPage()));
  for (const p of [helena, caio]) {
    p.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
    p.on("pageerror", (e) => problems.push(e.message));
  }
  await onboard(helena, "helena.prado@aurora.example");
  await onboard(caio, "caio.nunes@vertice.example");
});
test.afterAll(async () => { for (const c of contexts) await c.close(); });

test("cria com capa; o que foi digitado permanece quando o servidor recusa", async () => {
  await caio.goto("/eventos");
  await expect(caio.getByText("Nada marcado por enquanto")).toBeVisible();
  await caio.getByRole("link", { name: "Criar evento" }).click();
  await expect(caio.getByLabel("Evento oficial")).toHaveCount(0);
  const photo = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: "#1673ff" } }).jpeg().toBuffer();
  await caio.locator("input[type=file]").setInputFiles({ name: "capa.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(caio.getByRole("button", { name: "Trocar foto de capa" })).toBeVisible();
  await caio.getByLabel("Título").fill("Corrida no parque");
  await caio.getByLabel("Descrição").fill("Cinco quilômetros, sem pressa");
  await caio.getByLabel("Data").fill(day(7));
  await caio.getByLabel("Início", { exact: true }).fill("06:30");
  await caio.getByLabel("Término").fill("06:30");
  await caio.getByLabel("Local").fill("Portão 2");
  await caio.getByLabel("Vagas").fill("1");
  await caio.getByRole("button", { name: "Publicar evento" }).click();
  await expect(caio.getByRole("main").getByRole("alert")).toContainText("diferente do início");
  await expect(caio.getByLabel("Título")).toHaveValue("Corrida no parque");
  await caio.getByLabel("Término").fill("08:00");
  await caio.getByRole("button", { name: "Publicar evento" }).click();
  await expect(caio).toHaveURL(/\/eventos\/[0-9a-f-]{36}$/);
  await expect(caio.getByRole("heading", { name: "Corrida no parque" })).toBeVisible();
  await expect(caio.getByText("06:30 às 08:00")).toBeVisible();
  const src = await caio.locator('img[src^="/midia/events/"]').getAttribute("src");
  const meta = await sharp(await (await helena.request.get(src!)).body()).metadata();
  expect([meta.format, meta.width, meta.height]).toEqual(["webp", 1600, 800]);
});

test("evento cheio leva à fila, e a desistência confirma quem espera", async () => {
  await helena.goto("/inicio");
  await helena.getByRole("link", { name: /Corrida no parque/ }).click();
  await answer(helena).getByRole("button", { name: "Entrar na fila" }).click();
  await expect(helena.getByText("1º lugar na lista de espera")).toBeVisible();
  await caio.reload();
  await expect(caio.getByRole("list", { name: "Lista de espera" })).toContainText("Helena Prado");
  await answer(caio).getByRole("button", { name: "Não vou" }).click();
  await expect(caio.getByText("Ninguém vê essa resposta")).toBeVisible();
  await helena.reload();
  await expect(helena.getByText("Abriu uma vaga e sua presença foi confirmada.")).toBeVisible();
  await expect(helena.getByRole("list", { name: "Quem vai" })).toContainText("Helena Prado");
});

test("conversa, arquivo para a agenda e aviso de mudança", async () => {
  await helena.getByLabel("Comentário", { exact: true }).fill("Tem bicicletário?");
  await helena.getByRole("button", { name: "Enviar comentário" }).click();
  await expect(helena.getByRole("list", { name: "Comentários" })).toContainText("Tem bicicletário?");
  const ics = await helena.request.get(`${helena.url()}/agenda.ics`);
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(await ics.text()).toContain("SUMMARY:Corrida no parque");

  await caio.getByRole("link", { name: "Editar", exact: true }).click();
  await expect(caio.getByLabel("Início", { exact: true })).toHaveValue("06:30");
  await caio.getByLabel("Local").fill("Portão 5");
  await caio.getByRole("button", { name: "Salvar alterações" }).click();
  await expect(caio.getByText("Portão 5")).toBeVisible();
  await expect(caio.locator('img[src^="/midia/events/"]')).toBeVisible();
  await helena.reload();
  await expect(helena.getByText("mudou depois da sua resposta")).toBeVisible();
  await answer(helena).getByRole("button", { name: "Vou", exact: true }).click();
  await expect(helena.getByText("mudou depois da sua resposta")).toHaveCount(0);
});

test("calendário mostra o evento no dia certo", async () => {
  const d = day(7);
  await helena.goto(`/eventos?ver=calendario&mes=${d.slice(0, 7)}`);
  await helena.getByRole("link", { name: new RegExp(`, ${Number(d.slice(8))} de .*1 evento`) }).click();
  await expect(helena).toHaveURL(new RegExp(`dia=${d}`));
  await expect(helena.getByRole("list").filter({ hasText: "Portão 5" }).last()).toContainText("Corrida no parque");
});

test("rascunho é só de quem criou, e evento oficial pede a segunda etapa", async () => {
  await helena.goto("/eventos/novo");
  await helena.getByLabel("Evento oficial").check();
  await helena.getByLabel("Título").fill("Encontro geral");
  await helena.getByLabel("Descrição").fill("Resultados e perguntas");
  await helena.getByLabel("Data").fill(day(9));
  await helena.getByLabel("Início", { exact: true }).fill("09:00");
  await helena.getByLabel("Término").fill("10:00");
  await helena.getByLabel("Local").fill("Auditório");
  await helena.getByRole("button", { name: "Publicar evento" }).click();
  await expect(helena.getByRole("main").getByRole("alert")).toContainText("duas etapas");
  await helena.getByLabel("Evento oficial").uncheck();
  await helena.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(helena.getByText("Rascunho: só você vê")).toBeVisible();
  expect((await caio.goto(helena.url()))!.status()).toBe(404);
  await helena.goto("/eventos?ver=meus");
  await expect(helena.getByRole("link", { name: "Encontro geral" })).toBeVisible();
  await helena.getByRole("link", { name: "Encontro geral" }).click();
  await helena.getByRole("button", { name: "Excluir rascunho" }).click();
  await helena.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(helena).toHaveURL(/ver=meus/);
  await expect(helena.getByRole("link", { name: "Encontro geral" })).toHaveCount(0);
});

for (const [scheme, width] of [["light", 1280], ["dark", 390]] as const) {
  test(`acessibilidade e largura: ${scheme}, ${width}px`, async () => {
    expect(problems.filter((p) => !p.includes("404"))).toEqual([]);
    const event = await id("public.events", "title", "Corrida no parque");
    // Um local longo é o que mais empurra a página para o lado.
    await sql("update public.events set location = 'Centro de convivência do parque, portão 5, ao lado da quadra coberta e do bicicletário' where id = $1", [event]);
    for (const p of [helena, caio]) { await p.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" }); await p.setViewportSize({ width, height: 860 }); }
    for (const [p, path] of [[helena, "/inicio"], [helena, "/eventos"], [helena, `/eventos?ver=calendario&mes=${day(7).slice(0, 7)}&dia=${day(7)}`], [helena, "/eventos?ver=historico"],
      [helena, "/eventos/novo"], [helena, `/eventos/${event}`], [caio, `/eventos/${event}`], [caio, `/eventos/${event}/editar`]] as const) {
      await p.goto(path);
      const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${path} ${v.id}: ${v.nodes[0].html}`)).toEqual([]);
      expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} rola para o lado`).toBe(true);
    }
  });
}

test("cancelamento avisa quem ia, com o motivo", async () => {
  await caio.goto(`/eventos/${await id("public.events", "title", "Corrida no parque")}`);
  await caio.getByRole("button", { name: "Cancelar evento" }).click();
  await caio.getByRole("dialog").getByLabel("Motivo").fill("Previsão de temporal");
  await caio.getByRole("dialog").getByRole("button", { name: "Cancelar evento" }).click();
  await expect(caio.getByText("Previsão de temporal")).toBeVisible();
  await helena.goto("/inicio");
  await expect(helena.getByRole("link", { name: /Corrida no parque.*Cancelado/ })).toBeVisible();
  await helena.getByRole("link", { name: /Corrida no parque/ }).click();
  await expect(helena.getByText("Previsão de temporal")).toBeVisible();
  await expect(answer(helena)).toHaveCount(0);
});
