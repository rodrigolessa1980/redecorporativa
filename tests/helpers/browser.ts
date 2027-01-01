import { expect, type Page } from "@playwright/test";
import { readCode } from "./local";

export async function enter(page: Page, email: string) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail corporativo").fill(email);
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();
  await page.getByLabel("Código de 6 números").fill(await readCode(email));
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

export async function onboard(page: Page, email: string) {
  await enter(page, email);
  await expect(page.getByRole("heading", { name: "Antes de entrar" })).toBeVisible();
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "Aceitar e continuar" }).click();
  await page.getByRole("button", { name: "Entrar no FLOW Connect" }).click();
  await expect(page).toHaveURL("/inicio");
}
