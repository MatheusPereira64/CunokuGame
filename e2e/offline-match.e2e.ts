import { expect, test, type Page } from "@playwright/test";

/** Evita o convite do app e as dicas de primeira partida, que cobririam a mesa. */
async function dismissOverlays(page: Page) {
  for (const name of ["Agora não", "Pular", "Não mostrar dicas", "Entendi"]) {
    const button = page.getByRole("button", { name, exact: true });
    if (await button.isVisible().catch(() => false)) await button.click().catch(() => undefined);
  }
}

test("joga uma partida inteira contra os bots até o fim", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByPlaceholder("Digite seu nome...").fill("E2E");
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);

  const deck = page.getByRole("button", { name: /BARALHO/ });
  const discard = page.getByRole("button", { name: "Descartar", exact: true });
  const gameOver = page.getByRole("dialog").getByText("Fim de Jogo", { exact: true });
  let turns = 0;

  // Na nossa vez: compra do baralho e descarta. Os bots jogam sozinhos até alguém declarar Cunoku
  // ou o baralho acabar. O limite evita que um travamento vire um teste infinito.
  for (let i = 0; i < 600 && !(await gameOver.isVisible()); i++) {
    await dismissOverlays(page);
    if (await discard.isVisible()) {
      await discard.click();
      turns++;
    } else if (await deck.isEnabled().catch(() => false)) {
      await deck.click({ timeout: 2000 }).catch(() => undefined);
    }
    await page.waitForTimeout(400);
  }

  await expect(gameOver).toBeVisible();
  await expect(page.getByRole("dialog").getByText(/O vencedor é/)).toBeVisible();
  expect(turns).toBeGreaterThan(2);

  // Fechando o resultado, a mesa continua com "Jogar de novo" e "Ver resultado"
  await page.keyboard.press("Escape");
  const endBar = page.getByRole("region", { name: "Fim de Jogo" });
  await expect(endBar).toBeVisible();
  await expect(page.getByText("Fim de Jogo", { exact: true }).first()).toBeVisible();
  await endBar.getByRole("button", { name: "Ver resultado" }).click();
  await expect(gameOver).toBeVisible();
  await page.keyboard.press("Escape");

  // Jogar de novo começa outra partida contra os mesmos bots
  const firstUrl = page.url();
  await endBar.getByRole("button", { name: "Jogar de novo" }).click();
  await expect(page).not.toHaveURL(firstUrl);
  await expect(page.getByText(/Rodada 1\b/)).toBeVisible();
  await expect(endBar).toBeHidden();
  expect(errors).toEqual([]);
});
