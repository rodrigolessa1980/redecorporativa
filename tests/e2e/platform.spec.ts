import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { enter, onboard } from "../helpers/browser";
import { resetData, totp } from "../helpers/local";

test.describe.configure({ mode: "serial" });

let context: BrowserContext, lia: Page, client: string;

test.beforeAll(async ({ browser }) => {
  await resetData();
  context = await browser.newContext({ deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  lia = await context.newPage();
});
test.afterAll(async () => { await context.close(); });

test("dono entra direto na plataforma, com a segunda etapa", async () => {
  await enter(lia, "lia.fontes@plataforma.example");
  await expect(lia).toHaveURL("/plataforma/verificar");
  await lia.goto("/plataforma/equipe");
  await expect(lia).toHaveURL("/plataforma/verificar");
  await lia.getByRole("button", { name: "Configurar" }).click();
  await lia.getByLabel("Código mostrado no aplicativo").fill(totp(await lia.getByTestId("chave").innerText()));
  await lia.getByRole("button", { name: "Ativar" }).click();
  await expect(lia.getByRole("heading", { name: "Clientes", exact: true })).toBeVisible();
  await lia.goto("/inicio");
  await expect(lia).toHaveURL("/plataforma");
});

test("cadastra um cliente, e o administrador dele entra", async ({ page }) => {
  await lia.getByRole("link", { name: "Cadastrar cliente" }).click();
  await lia.getByLabel("Nome do cliente").fill("Grupo Serra Azul");
  await lia.getByLabel("Domínio de e-mail").fill("aurora.example");
  await lia.getByLabel("Nome completo").fill("Nina Torres");
  await lia.getByLabel("E-mail corporativo").fill("nina.torres@aurora.example");
  await lia.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(lia.getByRole("main").getByRole("alert")).toContainText("já está em uso");
  await expect(lia.getByLabel("Nome do cliente")).toHaveValue("Grupo Serra Azul");
  await lia.getByLabel("Domínio de e-mail").fill("@serraazul.example");
  await lia.getByLabel("E-mail corporativo").fill("nina.torres@serraazul.example");
  await lia.getByRole("button", { name: "Cadastrar cliente" }).click();
  await expect(lia.getByRole("heading", { name: "Grupo Serra Azul" })).toBeVisible();
  await expect(lia.getByText("Falta entrar")).toBeVisible();
  client = new URL(lia.url()).pathname;

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await lia.getByRole("button", { name: "Copiar convite" }).click();
  await expect(lia.getByRole("button", { name: "Convite copiado" })).toBeVisible();
  expect(await lia.evaluate(() => navigator.clipboard.readText())).toContain("nina.torres@serraazul.example");

  await onboard(page, "nina.torres@serraazul.example");
  await expect(page.getByText("Administração", { exact: true }).first()).toBeVisible();
  await page.goto("/plataforma");
  await expect(page).toHaveURL("/inicio");
  await lia.reload();
  await expect(lia.getByText("Já entrou")).toBeVisible();

  await lia.getByRole("button", { name: "Suspender" }).click();
  const dialog = lia.getByRole("dialog");
  await dialog.getByLabel("Motivo").fill("Contrato em pausa");
  await dialog.getByRole("button", { name: "Suspender acesso" }).click();
  await expect(lia.getByText("Acesso suspenso. Ninguém")).toBeVisible();
  await page.goto("/inicio");
  await expect(page).toHaveURL("/pendente");

  await lia.getByRole("button", { name: "Reativar" }).click();
  await dialog.getByLabel("Motivo").fill("Contrato retomado");
  await dialog.getByRole("button", { name: "Reativar acesso" }).click();
  await expect(dialog).toBeHidden();
  await page.goto("/inicio");
  await expect(page).toHaveURL("/inicio");
});

test("busca, equipe e textos padrão", async () => {
  await lia.goto("/plataforma?busca=serra");
  await expect(lia.getByRole("list", { name: "Clientes" }).getByRole("listitem")).toHaveCount(1);
  await lia.goto("/plataforma/equipe");
  await lia.getByRole("button", { name: "Autorizar pessoa" }).click();
  const dialog = lia.getByRole("dialog");
  await dialog.getByLabel("Nome").fill("Davi Rocha");
  await dialog.getByLabel("E-mail").fill("davi.rocha@externo.example");
  await dialog.getByRole("button", { name: "Autorizar" }).click();
  await expect(lia.getByRole("button", { name: "Retirar acesso de Davi Rocha" })).toBeVisible();
});

test("acessibilidade e largura", async () => {
  const errors: string[] = [];
  lia.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  for (const [scheme, width] of [["light", 1280], ["dark", 390]] as const) {
    await lia.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await lia.setViewportSize({ width, height: 860 });
    for (const [name, path] of [["clientes", "/plataforma"], ["novo", "/plataforma/clientes/novo"], ["cliente", client], ["equipe", "/plataforma/equipe"], ["termos", "/plataforma/termos"]]) {
      await lia.goto(path);
      const { violations } = await new AxeBuilder({ page: lia }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${path} ${v.id}: ${v.nodes[0].html}`)).toEqual([]);
      expect(await lia.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} rola para o lado`).toBe(true);
      if (process.env.SHOTS) await lia.screenshot({ path: `${process.env.SHOTS}/${scheme}-${name}.png`, fullPage: true });
    }
  }
  expect(errors).toEqual([]);
});
