import { expect, test } from "./fixtures";
import { dismissOverlays } from "./helpers";

test("sozinho na fila por 30 segundos, dá para começar com bots", async ({ page }) => {
  await page.clock.install();
  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Fila rápida" }).click();
  await page.getByRole("button", { name: "Entrar na fila" }).click();
  await expect(page.getByText("Procurando mesa…")).toBeVisible();
  const withBots = page.getByRole("button", { name: "Jogar com bots" });

  await page.clock.fastForward(20_000);
  await expect(page.getByText("Procurando mesa…")).toBeVisible();
  await expect(withBots).toBeHidden();

  await page.clock.fastForward(11_000);
  await expect(withBots).toBeVisible();
  await expect(page.getByText(/Ninguém mais na fila/)).toBeVisible();

  // Sai da fila de verdade: ninguém é pareado com quem já foi jogar
  const left = page.waitForRequest((r) => r.method() === "DELETE" && r.url().includes("/api/matchmaking/"));
  await withBots.click();
  await left;
  await expect(page).toHaveURL(/\/game\/offline/);
  await expect(page.getByText(/Rodada 1\b/)).toBeVisible();
});
