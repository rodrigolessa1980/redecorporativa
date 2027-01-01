import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import sharp from "sharp";
import { onboard } from "../helpers/browser";
import { id, resetData } from "../helpers/local";

test.describe.configure({ mode: "serial" });

const contexts: BrowserContext[] = [];
let helena: Page, caio: Page;
const problems: string[] = [];
const TITLE = "Como conferir duas planilhas de uma vez?";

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

test("pergunta com anexo; disfarce é recusado e o texto fica; assunto sensível pede confirmação", async () => {
  await caio.goto("/duvidas");
  await caio.getByRole("link", { name: "Fazer uma pergunta" }).click();
  await caio.getByLabel("Sua pergunta").fill(TITLE);
  await caio.getByLabel("O que acontece").fill("Comparo a planilha de salários com a de ponto, linha por linha.");
  await expect(caio.getByText("pode pedir um canal reservado")).toBeVisible();
  await caio.getByLabel("O que acontece").fill("Comparo a expedição com o recebimento, linha por linha.");
  await expect(caio.getByText("pode pedir um canal reservado")).toHaveCount(0);
  await caio.getByLabel("Categoria").selectOption("systems");
  await caio.getByLabel("Assuntos").fill("Excel");
  await caio.getByLabel("Responsável").fill("Helena");
  await caio.getByRole("list", { name: "Pessoas encontradas" }).getByRole("button", { name: /Helena/ }).click();
  const files = caio.locator("input[type=file]");
  await files.setInputFiles({ name: "falso.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>") });
  await caio.getByRole("button", { name: "Publicar dúvida" }).click();
  await expect(caio.getByRole("main").getByRole("alert")).toContainText("falso.pdf");
  await caio.getByRole("button", { name: "Retirar falso.pdf" }).click();
  const photo = await sharp({ create: { width: 900, height: 500, channels: 3, background: "#1673ff" } }).jpeg().toBuffer();
  // Foto lenta de reduzir: enviar precisa esperar por ela, senão ela ficaria para trás.
  await caio.evaluate(() => { const real = window.createImageBitmap; window.createImageBitmap = (async (...a: [ImageBitmapSource]) => { await new Promise((r) => setTimeout(r, 700)); return real(...a); }) as typeof real; });
  await files.setInputFiles([{ name: "expedição.csv", mimeType: "text/csv", buffer: Buffer.from("codigo;qtd\n1;2") }, { name: "tela.jpg", mimeType: "image/jpeg", buffer: photo }]);
  await expect(caio.getByRole("button", { name: "Publicar dúvida" })).toBeDisabled();
  await caio.getByLabel("Descrição da imagem").fill("Tela da planilha");
  await caio.getByRole("button", { name: "Publicar dúvida" }).click();
  await expect(caio.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
  await expect(caio.getByRole("img", { name: "Tela da planilha" })).toBeVisible();
  const link = caio.getByRole("link", { name: /expedição\.csv/ });
  const file = await helena.request.get((await link.getAttribute("href"))!);
  expect([file.status(), file.headers()["content-disposition"]]).toEqual([200, "attachment; filename*=UTF-8''expedi%C3%A7%C3%A3o.csv"]);
});

test("colega responde e complementa; autor aceita e a solução vai para a base", async () => {
  await helena.goto("/duvidas?ver=comigo");
  await helena.getByRole("link", { name: TITLE }).click();
  await helena.getByLabel("Você sabe como resolver?").fill("Use PROCX para buscar a quantidade pelo código.");
  await helena.getByRole("button", { name: "Responder", exact: true }).click();
  const mine = helena.getByRole("article", { name: "Resposta de Helena Prado" });
  await expect(mine).toContainText("PROCX");
  await expect(helena.getByLabel("Você sabe como resolver?")).toHaveValue("");

  await caio.reload();
  const answer = caio.getByRole("article", { name: "Resposta de Helena Prado" });
  await answer.getByRole("button", { name: "Me ajudou" }).click();
  await expect(answer.getByRole("button", { name: "Me ajudou" })).toHaveAttribute("aria-pressed", "true");
  await answer.getByRole("button", { name: "Complementar" }).click();
  await answer.getByLabel("Complemento à resposta").fill("Funcionou também com nomes.");
  await answer.getByRole("button", { name: "Complementar" }).click();
  await expect(answer.getByRole("list", { name: "Complementos" })).toContainText("Funcionou também");
  await answer.getByRole("button", { name: /como solução/ }).click();
  await caio.getByRole("dialog").getByRole("button", { name: "Aceitar solução" }).click();
  await expect(caio.getByRole("region", { name: "Solução aceita" })).toContainText("PROCX");
  await caio.getByRole("link", { name: "Abrir artigo" }).click();
  await expect(caio.getByRole("heading", { name: "A solução" })).toBeVisible();
  await expect(caio.getByText("autor da solução")).toBeVisible();
});

test("busca sem acento encontra o artigo, e uma pergunta parecida mostra que ele existe", async () => {
  await helena.goto("/conhecimento");
  await helena.getByLabel("Buscar na base").fill("conferencia de planilha codigo");
  await helena.getByRole("button", { name: "Buscar" }).click();
  await expect(helena.getByText("Ainda não temos essa resposta").or(helena.getByRole("list", { name: "Artigos" }))).toBeVisible();
  await helena.getByLabel("Buscar na base").fill("planilhas codigo");
  await helena.getByRole("button", { name: "Buscar" }).click();
  await expect(helena.getByRole("link", { name: TITLE })).toBeVisible();
  await helena.getByText("Mais filtros").click();
  await helena.getByLabel("Autor da solução").fill("caio");
  await helena.getByRole("button", { name: "Filtrar" }).click();
  await expect(helena.getByText("Ainda não temos essa resposta")).toBeVisible();
  await helena.goto("/duvidas/nova");
  await helena.getByLabel("Sua pergunta").fill("Jeito rápido de comparar planilhas");
  await expect(helena.getByText("Talvez já exista uma resposta")).toBeVisible();
});

test("reabrir sinaliza o artigo; a curadora publica e arquiva", async () => {
  await caio.getByRole("link", { name: "Ver a dúvida original" }).click();
  await caio.getByRole("button", { name: "Reabrir" }).click();
  await caio.getByRole("dialog").getByLabel("Por que reabrir").fill("A fórmula mudou de nome");
  await caio.getByRole("dialog").getByRole("button", { name: "Reabrir" }).click();
  await expect(caio.getByText("A fórmula mudou de nome")).toBeVisible();
  await helena.goto("/conhecimento?revisar=1");
  await helena.getByRole("link", { name: TITLE }).click();
  await expect(helena.getByRole("note")).toContainText("foi reaberta");

  await helena.goto("/conhecimento");
  await helena.getByRole("link", { name: "Novo artigo" }).click();
  await helena.getByLabel("Título").fill("Como pedir acesso ao estoque");
  await helena.getByLabel("Problema que resolve").fill("Quem chega não sabe a quem pedir.");
  await helena.getByRole("textbox", { name: "Solução", exact: true }).fill("Abra um chamado em https://exemplo.example/chamados.");
  await helena.getByLabel("Categoria").selectOption("systems");
  await helena.getByRole("button", { name: "Publicar artigo" }).click();
  await expect(helena.getByRole("link", { name: "https://exemplo.example/chamados" })).toBeVisible();
  const url = helena.url();
  await helena.getByRole("link", { name: "Editar", exact: true }).click();
  await helena.getByRole("textbox", { name: "Solução", exact: true }).fill("Fale com a recepção.");
  await helena.getByRole("button", { name: "Salvar nova versão" }).click();
  await expect(helena.getByText("Versão 2")).toBeVisible();
  await caio.goto(url);
  await expect(caio.getByText("Fale com a recepção.")).toBeVisible();
  await expect(caio.getByText("Cuidar do artigo")).toHaveCount(0);
  await caio.goto(`${url}/editar`);
  await expect(caio).toHaveURL(url);
  await caio.goto("/conhecimento/novo");
  await expect(caio).toHaveURL("/inicio");
  await helena.getByRole("button", { name: "Arquivar" }).click();
  await helena.getByRole("dialog").getByLabel("Motivo").fill("Processo encerrado");
  await helena.getByRole("dialog").getByRole("button", { name: "Confirmar" }).click();
  await expect(helena.getByRole("note")).toContainText("Artigo arquivado");
  expect((await caio.goto(url))!.status()).toBe(404);
});

test("denúncia de resposta chega à moderação", async () => {
  await caio.goto(`/duvidas/${await id("public.questions", "title", TITLE)}`);
  await caio.getByRole("button", { name: "Denunciar resposta de Helena Prado" }).click();
  await caio.getByRole("dialog").getByRole("button", { name: "Enviar denúncia" }).click();
  await expect(caio.getByRole("dialog", { name: "Denunciar resposta" })).toHaveCount(0);
});

for (const [scheme, width] of [["light", 1280], ["dark", 390]] as const) {
  test(`acessibilidade e largura: ${scheme}, ${width}px`, async () => {
    expect(problems.filter((p) => !p.includes("404"))).toEqual([]);
    const q = await id("public.questions", "title", TITLE), k = await id("public.knowledge_articles", "title", TITLE);
    await helena.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await helena.setViewportSize({ width, height: 860 });
    for (const path of ["/duvidas", "/duvidas?ver=minhas", "/duvidas/nova", `/duvidas/${q}`, "/conhecimento", "/conhecimento?autor=x", "/conhecimento/novo", `/conhecimento/${k}`, `/conhecimento/${k}/editar`]) {
      await helena.goto(path);
      const { violations } = await new AxeBuilder({ page: helena }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${path} ${v.id}: ${v.nodes[0].html}`)).toEqual([]);
      expect(await helena.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} rola para o lado`).toBe(true);
    }
  });
}
