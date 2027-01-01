import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import sharp from "sharp";
import { onboard } from "../helpers/browser";
import { activate, id, resetData, sql } from "../helpers/local";

test.describe.configure({ mode: "serial" });

const contexts: BrowserContext[] = [];
let helena: Page, caio: Page;
const problems: string[] = [];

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

test("preenche habilidades e interesses, e uma colega encontra pela pergunta", async () => {
  await caio.goto("/configuracoes/perfil");
  await caio.getByLabel("Habilidades").fill("Logística");
  await caio.getByLabel("Habilidades").press("Enter");
  await caio.getByLabel("Habilidades").fill("Power BI");
  await caio.getByLabel("Posso ajudar colegas").check();
  await caio.getByRole("button", { name: "Adicionar" }).click();
  await caio.getByLabel("Título").fill("Operador de empilhadeira");
  await caio.getByLabel("Ano").fill("2021");
  await caio.getByRole("button", { name: "Salvar vida profissional" }).click();
  await expect(caio.getByText("Vida profissional salva.")).toBeVisible();
  await caio.getByLabel("Esportes").fill("Corrida");
  await caio.getByRole("button", { name: "Salvar vida pessoal" }).click();
  await expect(caio.getByText("Vida pessoal salva.")).toBeVisible();

  await helena.goto("/inicio");
  await helena.getByLabel("Buscar pessoas").fill("Quem sabe power bi?");
  await helena.getByRole("button", { name: "Buscar" }).click();
  await helena.getByRole("link", { name: "Caio Nunes" }).click();
  await expect(helena.getByRole("heading", { name: "Caio Nunes" })).toBeVisible();
  await expect(helena.getByText("Operador de empilhadeira")).toBeVisible();
  await expect(helena.getByText("caio.nunes@")).toHaveCount(0);
  await helena.getByRole("button", { name: "Seguir Caio Nunes" }).click();
  await expect(helena.getByRole("button", { name: "Seguir Caio Nunes" })).toHaveAttribute("aria-pressed", "true");
});

test("foto de perfil e publicação com foto, sem a localização do arquivo", async () => {
  const photo = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#1673ff" } })
    .withExif({ IFD0: { Copyright: "segredo-no-arquivo" } }).jpeg().toBuffer();
  const file = { name: "foto.jpg", mimeType: "image/jpeg", buffer: photo };
  await caio.locator("input[type=file]").setInputFiles(file);
  await expect(caio.getByRole("button", { name: "Trocar foto" })).toBeVisible();

  await caio.goto("/inicio");
  await caio.getByLabel("O que você quer contar").fill("Primeiro dia na nova doca");
  await caio.getByRole("form", { name: "Nova publicação" }).locator("input[type=file]").setInputFiles(file);
  await caio.getByLabel("Descrição da foto 1").fill("Doca azul");
  await caio.getByRole("button", { name: "Publicar", exact: true }).click();
  const card = caio.getByRole("article", { name: "Publicação de Caio Nunes" });
  await expect(card).toContainText("Primeiro dia na nova doca");
  const src = await card.locator('img[src^="/midia/posts/"]').getAttribute("src");
  const served = await caio.request.get(src!);
  expect(served.headers()["cache-control"]).toContain("private");
  const meta = await sharp(await served.body()).metadata();
  expect([meta.format, meta.width, meta.exif]).toEqual(["webp", 1600, undefined]);
  expect((await helena.request.get(src!)).status()).toBe(200);
  await sql("update public.posts set audience = 'only_me'");
  expect((await helena.request.get(src!)).status()).toBe(404);
  await sql("update public.posts set audience = 'organization'");
});

test("arquivo que não é imagem é recusado e o texto permanece", async () => {
  // Foto lenta de reduzir: enviar precisa esperar por ela, senão ela ficaria para trás.
  await caio.evaluate(() => { const real = window.createImageBitmap; window.createImageBitmap = (async (...a: [ImageBitmapSource]) => { await new Promise((r) => setTimeout(r, 700)); return real(...a); }) as typeof real; });
  await caio.getByLabel("O que você quer contar").fill("Com anexo errado");
  await caio.getByRole("form", { name: "Nova publicação" }).locator("input[type=file]").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("<html>") });
  await caio.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(caio.getByRole("main").getByRole("alert")).toContainText("Não conseguimos ler uma das fotos");
  await expect(caio.getByLabel("O que você quer contar")).toHaveValue("Com anexo errado");
});

test("reage, comenta, responde e compartilha", async () => {
  await helena.goto("/inicio");
  const card = helena.getByRole("article", { name: "Publicação de Caio Nunes" }).first();
  await card.getByRole("button", { name: "Escolher outra reação" }).click();
  await helena.getByRole("button", { name: "Parabéns", exact: true }).click();
  await card.getByRole("button", { name: "Comentar" }).click();
  await card.getByLabel("Comentário", { exact: true }).fill("Que bonita!");
  await card.getByRole("button", { name: "Enviar comentário" }).click();
  await expect(card.getByText("Que bonita!")).toBeVisible();

  await caio.goto("/inicio");
  const mine = caio.getByRole("article", { name: "Publicação de Caio Nunes" }).first();
  await mine.getByRole("button", { name: "1 comentário" }).click();
  await mine.getByRole("button", { name: "Responder" }).click();
  await mine.getByLabel("Resposta a Helena Prado").fill("Obrigado");
  await mine.getByRole("button", { name: "Enviar comentário" }).click();
  await expect(mine.getByRole("list", { name: "Respostas a Helena Prado" })).toContainText("Obrigado");

  await card.getByRole("button", { name: "Compartilhar" }).click();
  await helena.getByRole("dialog").getByLabel("Seu comentário").fill("Olhem a doca");
  await helena.getByRole("dialog").getByRole("button", { name: "Compartilhar" }).click();
  await expect(helena.getByRole("article", { name: "Publicação de Helena Prado" })).toContainText("Primeiro dia na nova doca");
  await helena.reload();
  await expect(card.getByRole("button", { name: "Parabéns", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
});

test("edita, guarda e exclui a própria publicação", async () => {
  await caio.goto("/publicar");
  await caio.getByLabel("O que você quer contar").fill("Rascunho com eros");
  await caio.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(caio).toHaveURL(/\/publicacao\//);
  const menu = (name: string) => caio.getByRole("button", { name: "Mais opções" }).click().then(() => caio.getByRole("button", { name, exact: true }).click());
  await menu("Editar");
  await caio.getByRole("dialog").getByLabel("Texto").fill("Agora sem erros");
  await caio.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(caio.getByText("· editada")).toBeVisible();
  await menu("Guardar só para mim");
  await expect(caio.getByText("só você vê")).toBeVisible();
  expect((await helena.goto(caio.url()))!.status()).toBe(404);
  await menu("Excluir");
  await caio.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(caio).toHaveURL("/inicio");
  await expect(caio.getByText("Agora sem erros")).toHaveCount(0);
});

test("cria comunidade fechada; colega entra e só então lê", async () => {
  await caio.goto("/comunidades");
  await caio.getByRole("button", { name: "Criar comunidade" }).click();
  const form = caio.getByRole("dialog", { name: "Nova comunidade" });
  await form.getByLabel("Nome").fill("Corrida de rua");
  await form.getByLabel("Descrição").fill("Treinos leves às quartas");
  await form.getByLabel("Só participantes").check();
  await form.getByRole("button", { name: "Criar comunidade" }).click();
  await expect(caio.getByRole("heading", { name: "Corrida de rua" })).toBeVisible();
  await caio.getByLabel("O que você quer contar").fill("Domingo às seis");
  await caio.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(caio.getByText("Domingo às seis")).toBeVisible();
  await caio.getByRole("button", { name: "Sair de Corrida de rua" }).click();
  await expect(caio.getByRole("main").getByRole("alert").first()).toContainText("sem responsável");

  await helena.goto(caio.url());
  await expect(helena.getByText("A conversa é de quem participa")).toBeVisible();
  await expect(helena.getByText("Domingo às seis")).toHaveCount(0);
  await helena.getByRole("button", { name: "Participar de Corrida de rua" }).click();
  await expect(helena.getByText("Domingo às seis")).toBeVisible();
});

test("denúncia chega à moderação e bloqueio esconde a pessoa", async () => {
  const livia = await activate("livia.ramos@vertice.example");
  await livia.rpc("save_my_profile", { p_display_name: "Lívia Ramos", p_nickname: null, p_bio: null });
  const target = await id("public.posts", "body", "Primeiro dia na nova doca");
  expect((await livia.rpc("report_content", { p_type: "post", p_id: target, p_reason: "exposure", p_details: null })).error).toBeNull();
  await helena.goto("/admin/denuncias");
  await expect(helena.getByRole("list", { name: "Denúncias" })).toContainText("Primeiro dia na nova doca");
  await helena.getByRole("button", { name: "Manter conteúdo" }).click();
  await helena.getByRole("dialog").getByLabel("Justificativa").fill("Nada irregular");
  await helena.getByRole("dialog").getByRole("button", { name: "Manter" }).click();
  await expect(helena.getByRole("dialog").getByRole("alert")).toContainText("duas etapas");

  await caio.goto("/admin/denuncias");
  await expect(caio).toHaveURL("/inicio");
  await caio.goto(`/perfil/${await id("public.users", "email", "livia.ramos@vertice.example")}`);
  await caio.getByRole("button", { name: "Mais opções" }).click();
  await caio.getByRole("button", { name: "Bloquear" }).click();
  await caio.getByRole("dialog").getByRole("button", { name: "Bloquear" }).click();
  await expect(caio.getByRole("button", { name: "Desbloquear Lívia Ramos" })).toBeVisible();
  await caio.goto("/pessoas");
  await expect(caio.getByRole("link", { name: "Lívia Ramos" })).toHaveCount(0);
});

for (const [scheme, width] of [["light", 1280], ["dark", 390]] as const) {
  test(`acessibilidade e largura: ${scheme}, ${width}px`, async () => {
    expect(problems.filter((p) => !p.includes("404"))).toEqual([]);
    const community = await id("public.communities", "name", "Corrida de rua"), person = await id("public.users", "email", "caio.nunes@vertice.example");
    const post = await id("public.posts", "body", "Primeiro dia na nova doca");
    await helena.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await helena.setViewportSize({ width, height: 860 });
    for (const path of ["/inicio", "/pessoal", "/profissional", "/publicar", "/pessoas", "/comunidades", "/salvos", "/configuracoes/perfil",
      "/configuracoes/privacidade", "/admin/denuncias", `/comunidades/${community}`, `/perfil/${person}`, `/publicacao/${post}`]) {
      await helena.goto(path);
      const { violations } = await new AxeBuilder({ page: helena }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${path} ${v.id}: ${v.nodes[0].html}`)).toEqual([]);
      expect(await helena.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} rola para o lado`).toBe(true);
    }
  });
}
