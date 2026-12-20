import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

// O servidor dos testes não tem banco: as respostas da conta são simuladas aqui.
// As regras de verdade (senha, código, o que é apagado) estão em shared/accountService.test.ts
async function mockAccountApi(page: Page, passwordReset: boolean) {
  const sent: { path: string; body: any }[] = [];
  await page.route("**/api/rank/account/*", async (route) => {
    const path = new URL(route.request().url()).pathname.split("/").pop()!;
    if (path === "options") return route.fulfill({ json: { passwordReset } });
    const body = route.request().postDataJSON();
    sent.push({ path, body });
    if (path === "forgot") return route.fulfill({ status: 202, json: { ok: true } });
    if (path === "reset") return route.fulfill({ status: 400, json: { message: "invalid_code" } });
    if (body.password !== "senha-certa") return route.fulfill({ status: 403, json: { message: "invalid_credentials" } });
    return route.fulfill({ json: { deleted: true, playerId: "p1" } });
  });
  return sent;
}

test("política de privacidade abre pelas configurações, troca de idioma e leva à exclusão", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Configurações" }).click();
  await page.getByRole("button", { name: "Política de privacidade" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Política de privacidade" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Com a conta do ranking" })).toBeVisible();
  await page.getByLabel("Idioma").selectOption("en");
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  await expect(page.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", /issues\/new\?template=privacy_request\.yml$/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Delete account" }).click();
  await expect(page).toHaveURL(/\/excluir-conta$/);
  await expect(page.getByRole("heading", { level: 1, name: "Delete account" })).toBeVisible();
});

test("exclui a conta pela web só com e-mail e senha, depois de confirmar", async ({ page }) => {
  const sent = await mockAccountApi(page, false);
  await page.goto("/excluir-conta");
  const submit = page.getByRole("button", { name: "Excluir minha conta" });
  await page.getByLabel("E-mail").fill("ana@teste.dev");
  await page.getByLabel("Senha").fill("senha-errada");
  await expect(submit).toBeDisabled();
  await page.getByLabel("Entendi que não dá para desfazer").check();
  await submit.click();
  await expect(page.getByRole("alert")).toHaveText("E-mail ou senha incorretos");
  // Sem o envio de e-mail ligado, a recuperação não é oferecida
  await expect(page.getByText("Esqueci a senha")).toHaveCount(0);
  await page.getByLabel("Senha").fill("senha-certa");
  await submit.click();
  await expect(page.getByRole("heading", { name: "Conta excluída" })).toBeVisible();
  expect(sent.at(-1)).toEqual({ path: "delete", body: { email: "ana@teste.dev", password: "senha-certa" } });
});

test("esqueci a senha pede o código e avisa quando ele está errado", async ({ page }) => {
  const sent = await mockAccountApi(page, true);
  await page.goto("/?tab=profile");
  await page.getByRole("button", { name: "Editar perfil e conta" }).click();
  await page.getByRole("button", { name: /Conta do ranking|Conta/ }).last().click();
  await expect(page.getByRole("link", { name: "Política de privacidade" })).toBeVisible();
  await expect(page.getByText("a recuperação por e-mail ainda não está ligada")).toHaveCount(0);
  await page.getByRole("button", { name: "Entrar", exact: true }).first().click();
  await page.getByRole("button", { name: "Esqueci a senha" }).click();
  await page.getByLabel("E-mail").fill("ana@teste.dev");
  await page.getByRole("button", { name: "Enviar código" }).click();
  await expect(page.getByText("Se houver uma conta com ana@teste.dev")).toBeVisible();
  await page.getByLabel("Código de 6 números").fill("12a3456");
  await expect(page.getByLabel("Código de 6 números")).toHaveValue("123456");
  await page.getByLabel("Senha nova").fill("senha-nova-1");
  await page.getByRole("button", { name: "Trocar senha e entrar" }).click();
  await expect(page.getByRole("alert")).toHaveText("Código errado ou vencido. Confira ou peça outro.");
  expect(sent.map((s) => s.path)).toEqual(["forgot", "reset"]);
  expect(sent[0]!.body).toEqual({ email: "ana@teste.dev", language: "pt" });
});
