import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { readCode, resetData, totp } from "../helpers/local";

test.describe.configure({ mode: "serial" });

let helena: BrowserContext, caio: BrowserContext, admin: Page;

async function enter(page: Page, email: string) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail corporativo").fill(email);
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();
  await page.getByLabel("Código de 6 números").fill(await readCode(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

async function onboard(page: Page, email: string) {
  await enter(page, email);
  await expect(page.getByRole("heading", { name: "Antes de entrar" })).toBeVisible();
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Aceitar e continuar" }).click();
  await page.getByRole("button", { name: "Entrar no FLOW Connect" }).click();
  await expect(page).toHaveURL("/inicio");
}

test.beforeAll(async ({ browser }) => {
  await resetData();
  helena = await browser.newContext({ deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  caio = await browser.newContext({ deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  admin = await helena.newPage();
});
test.afterAll(async () => { await helena.close(); await caio.close(); });

test("visitante é levado para a entrada e domínio externo é recusado", async ({ page }) => {
  await page.goto("/admin/usuarios");
  await expect(page).toHaveURL("/entrar");
  await page.getByLabel("E-mail corporativo").fill("alguem@externo.example");
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("domínio autorizado");
  await expect(page.getByLabel("E-mail corporativo")).toHaveValue("alguem@externo.example");
});

test("cadastro completo, sem etapa obrigatória de rede social", async () => {
  await onboard(admin, "helena.prado@aurora.example");
  await expect(admin.getByRole("heading", { name: "Olá, Helena" })).toBeVisible();
  const session = (await helena.cookies()).filter((c) => c.name.startsWith("flow-session"));
  expect(session.length).toBeGreaterThan(0);
  expect(session.every((c) => c.httpOnly)).toBe(true);
});

test("administração pede a segunda etapa antes de alterar", async () => {
  await admin.goto("/admin/empresas");
  await admin.getByRole("button", { name: "Nova empresa" }).click();
  const dialog = admin.getByRole("dialog", { name: "Nova empresa" });
  await dialog.getByLabel("Nome").fill("Solar Serviços");
  await dialog.getByRole("button", { name: "Salvar empresa" }).click();
  await expect(dialog.getByRole("alert")).toContainText("duas etapas");

  await admin.goto("/configuracoes/seguranca");
  await admin.getByRole("button", { name: "Configurar" }).click();
  const secret = await admin.getByTestId("chave").innerText();
  await admin.getByLabel("Código mostrado no aplicativo").fill(totp(secret));
  await admin.getByRole("button", { name: "Ativar" }).click();
  await expect(admin.getByText("Confirmada nesta sessão")).toBeVisible();

  await admin.goto("/admin/empresas");
  await admin.getByRole("button", { name: "Nova empresa" }).click();
  await dialog.getByLabel("Nome").fill("Solar Serviços");
  await dialog.getByRole("button", { name: "Salvar empresa" }).click();
  await expect(dialog).toBeHidden();
  await expect(admin.getByRole("list", { name: "Empresas" }).getByText("Solar Serviços")).toBeVisible();
});

test("importa a planilha do RH e informa a linha com erro", async () => {
  await admin.goto("/admin/colaboradores");
  await admin.getByText("Importar planilha").click();
  await admin.getByLabel("Empresa").selectOption({ label: "Aurora Alimentos" });
  const upload = (body: string) => admin.getByLabel("Arquivo").setInputFiles({ name: "rh.csv", mimeType: "text/csv", buffer: Buffer.from(body) });
  await upload("nome;email;filial\nAna Luz;ana.luz@aurora.example;Matriz\nBeto Cruz;beto@aurora.example;Inexistente\n");
  await admin.getByRole("button", { name: "Importar", exact: true }).click();
  await expect(admin.getByRole("main").getByRole("alert")).toContainText("Linha 3 do arquivo: a filial não existe");
  await upload("nome;email;matricula;filial;admissao\nAna Luz;ana.luz@aurora.example;0099;Matriz;05/03/2024\n");
  await admin.getByRole("button", { name: "Importar", exact: true }).click();
  await expect(admin.getByText("1 novos e 0 atualizados")).toBeVisible();
  await expect(admin.getByText("ana.luz@aurora.example")).toBeVisible();
});

test("suspensão derruba uma sessão aberta e o colaborador não vê a administração", async () => {
  const page = await caio.newPage();
  await onboard(page, "caio.nunes@vertice.example");
  await expect(page.getByText("Administração")).toHaveCount(0);
  await page.goto("/admin/auditoria");
  await expect(page).toHaveURL("/inicio");

  await admin.goto("/admin/usuarios");
  await admin.getByRole("button", { name: "Suspender Caio Nunes" }).click();
  const dialog = admin.getByRole("dialog", { name: "Suspender Caio Nunes" });
  await dialog.getByLabel("Motivo").fill("Teste de suspensão");
  await dialog.getByRole("button", { name: "Suspender" }).click();
  await expect(dialog).toBeHidden();

  await page.goto("/configuracoes/perfil");
  await expect(page).toHaveURL("/pendente");
  await expect(page.getByText("Caio Nunes")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Seu acesso está suspenso" })).toBeVisible();
});

test("pessoa fora da lista pede análise e é aprovada", async ({ page }) => {
  await enter(page, "vitor.santana@aurora.example");
  await page.getByLabel("Nome completo").fill("Vitor Santana");
  await page.getByLabel("Matrícula").fill("1900");
  await page.getByRole("button", { name: "Enviar para análise" }).click();
  await admin.goto("/admin/usuarios?situacao=pending");
  await admin.getByRole("button", { name: "Aprovar Vitor Santana" }).click();
  const dialog = admin.getByRole("dialog", { name: "Confirmar vínculo" });
  await dialog.getByLabel("Como o vínculo foi confirmado").fill("Conferido com o RH");
  await dialog.getByRole("button", { name: "Aprovar acesso" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Verificar de novo" }).click();
  await expect(page.getByRole("heading", { name: "Antes de entrar" })).toBeVisible();
});

const PAGES = ["/inicio", "/configuracoes/perfil", "/configuracoes/seguranca", "/admin", "/admin/colaboradores", "/admin/usuarios",
  "/admin/permissoes", "/admin/organizacoes", "/admin/empresas", "/admin/filiais", "/admin/departamentos", "/admin/dominios", "/admin/termos", "/admin/auditoria"];

for (const [scheme, width] of [["light", 1280], ["dark", 390]] as const) {
  test(`acessibilidade e largura: ${scheme}, ${width}px`, async () => {
    await admin.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await admin.setViewportSize({ width, height: 860 });
    const errors: string[] = [];
    admin.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    for (const path of PAGES) {
      await admin.goto(path);
      const { violations } = await new AxeBuilder({ page: admin }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(violations.map((v) => `${path} ${v.id}: ${v.nodes[0].html}`)).toEqual([]);
      expect(await admin.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} rola para o lado`).toBe(true);
      if (process.env.SHOTS) await admin.screenshot({ path: `${process.env.SHOTS}/${scheme}${path.replaceAll("/", "-")}.png` });
    }
    expect(errors).toEqual([]);
  });
}

test("telas de entrada são acessíveis nos dois temas", async ({ page }) => {
  for (const [scheme, width] of [["light", 1280], ["dark", 390]] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 860 });
    await page.goto("/entrar");
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${scheme}-entrar.png` });
  }
});
