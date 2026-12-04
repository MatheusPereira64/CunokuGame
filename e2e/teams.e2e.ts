import { expect, test } from "./fixtures";
import { dismissOverlays, gameOverDialog, playStep } from "./helpers";

test("2 contra 2 contra bots: equipes na mesa, resultado por dupla e desafios da semana", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByPlaceholder("Digite seu nome...").fill("Ana");
  await page.locator("#botCount").click();
  await page.getByRole("option", { name: "3 Bots" }).click();
  await page.getByRole("button", { name: /Regras padrão/ }).click();
  await page.getByRole("button", { name: "1", exact: true }).click();
  await page.getByRole("button", { name: "2 contra 2" }).click();
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);

  // Cada assento mostra a sua equipe
  await expect(page.getByText(/Equipe A/).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Equipe B/).first()).toBeVisible();

  const ended = page.getByText("Fim de Jogo", { exact: true }).first();
  for (let i = 0; i < 900 && !(await ended.isVisible()); i++) {
    await playStep(page, true);
    await page.waitForTimeout(250);
  }
  const over = gameOverDialog(page);
  if (!(await over.isVisible())) await page.getByRole("button", { name: "Ver resultado" }).click();
  await expect(over).toBeVisible();

  // Resultado por dupla e o título com a equipe vencedora
  const dialog = page.locator("[role=dialog]").filter({ hasText: "Fim de Jogo" });
  await expect(dialog.getByText(/A equipe [AB] venceu!/)).toBeVisible();
  await expect(dialog.getByText("Equipe A", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Equipe B", { exact: true })).toBeVisible();

  // A partida contou nos desafios da semana
  const weekly = await page.evaluate(() => JSON.parse(localStorage.getItem("cunoku_weekly") || "null"));
  expect(weekly?.week).toMatch(/^\d{4}-W\d{2}$/);
  expect(Object.keys(weekly.progress).length + weekly.done.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
