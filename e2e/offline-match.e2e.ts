import { expect, test } from "./fixtures";
import { dismissOverlays, gameOverDialog } from "./helpers";

test("joga uma partida inteira contra os bots até o fim", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  // O servidor é local: se a internet do computador cair no meio, os eventos não podem ficar guardados na fila
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "onLine", { get: () => true }));

  // Medição anônima: cada passo sai uma vez, só com o nome do passo e o dia
  const usage: { event: string; day: string }[] = [];
  page.on("request", (req) => {
    if (req.url().endsWith("/api/rank/metrics/usage")) usage.push(...req.postDataJSON().events);
  });

  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByLabel("Seu nome (opcional)").fill("E2E");
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);

  const deck = page.getByRole("button", { name: /baralho/i });
  const discard = page.getByRole("button", { name: "Descartar", exact: true });
  const gameOver = gameOverDialog(page);
  let turns = 0;

  // Na nossa vez: compra do baralho e descarta. Os bots jogam sozinhos até alguém declarar Cunoku
  // ou o baralho acabar. O limite evita que um travamento vire um teste infinito.
  for (let i = 0; i < 600 && !(await gameOver.isVisible()); i++) {
    await dismissOverlays(page);
    if (await discard.isVisible()) {
      await discard.click();
      turns++;
    } else if (await deck.isEnabled({ timeout: 1000 }).catch(() => false)) {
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

  // Os bots da partida que terminou entraram no álbum, uma vez só
  await page.goto("/?tab=collection");
  await dismissOverlays(page);
  await page.getByRole("button", { name: /Álbum de bots/ }).click();
  await expect(page.getByRole("dialog").getByText(/Partidas: 1 · Vitórias suas: [01]$/)).toBeVisible();
  // Aparelho que já tinha algo guardado não conta como novato; a segunda partida só começou
  await expect.poll(() => usage.map((u) => u.event).sort()).toEqual(["day", "end.bots", "start.bots", "start.bots"]);
  expect(usage.every((u) => Object.keys(u).sort().join() === "day,event")).toBe(true);
  expect(errors).toEqual([]);
});
