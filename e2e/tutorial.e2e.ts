import { expect, test } from "@playwright/test";
import { dismissOverlays } from "./helpers";

test("tutorial jogável guia as primeiras jogadas até o Cunoku", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByPlaceholder("Digite seu nome...").fill("Aluno");
  await page.locator("#botDifficulty").click();
  await page.getByRole("option", { name: /Tutorial/ }).click();
  await page.getByRole("button", { name: "Iniciar Partida" }).click();

  const coach = page.getByRole("status").filter({ hasText: /Tutorial ·/ });
  const deck = page.getByRole("button", { name: /BARALHO/ });
  const myCard = (i: number) => page.locator(`.player-hand-zone [data-card-target$=":${i}"]`);

  // 1. Comprar: vem o 7
  await expect(coach).toContainText("Toque no BARALHO", { timeout: 15_000 });
  await deck.click();
  await expect(coach).toContainText("Veio um 7");

  // 2. Espiar a própria carta
  await page.getByRole("button", { name: "Usar Habilidade" }).click();
  await page.getByRole("button", { name: "Carta 1 de Aluno" }).click();
  await page.getByRole("button", { name: "Ver carta" }).click();
  await expect(coach).toContainText(/vez do bot/i);

  // 3. Depois do bot, comprar o Rei e trocar
  await expect(coach).toContainText("Compre outra carta", { timeout: 20_000 });
  await deck.click();
  await expect(coach).toContainText("O Rei vale 0");
  await myCard(0).click();

  // 4. Depois do bot, comprar a Dama e descartar
  await expect(coach).toContainText("Compre mais uma carta", { timeout: 20_000 });
  await deck.click();
  await expect(coach).toContainText("A Dama vale 12");
  await page.getByRole("button", { name: "Descartar", exact: true }).click();

  // 5. Explica o Cunoku e libera a partida
  await expect(coach).toContainText("CUNOKU");
  await page.getByRole("button", { name: "Bora jogar" }).click();
  await expect(coach).toBeHidden();
  expect(errors).toEqual([]);
});
