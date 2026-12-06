import { expect, test } from "./fixtures";
import { dismissOverlays } from "./helpers";

test("chat rápido: a frase escolhida aparece no balão do jogador", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByPlaceholder("Digite seu nome...").fill("Ana");
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);

  await page.getByRole("button", { name: "Enviar emote ou frase" }).first().click();
  const phrases = page.getByRole("group", { name: "Frases rápidas" });
  await expect(phrases.getByRole("button")).toHaveCount(10);
  await phrases.getByRole("button", { name: "Boa sorte!" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Boa sorte!" })).toBeVisible();
  expect(errors).toEqual([]);
});
