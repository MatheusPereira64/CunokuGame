import { expect, test } from "./fixtures";
import { dismissOverlays } from "./helpers";
import { PROD_URL } from "../playwright.config";

// O service worker só existe no build de produção (npm run build)
test.use({ baseURL: PROD_URL, serviceWorkers: "allow" });

test("depois da primeira visita, o site abre e joga contra bots sem internet", async ({ page, context }) => {
  await page.goto("/");
  // Espera o service worker assumir a página e guardar o app
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
    }
    return reg.active?.state;
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Jogar Contra Bots" })).toBeVisible();

  // Sem rede de verdade: a página e o service worker não alcançam o servidor
  await context.setOffline(true);
  await context.route("**/*", (route) => route.abort("internetdisconnected"));
  await page.goto("/");
  await expect(page.getByText(/Sem internet/)).toBeVisible();
  await dismissOverlays(page);

  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByPlaceholder("Digite seu nome...").fill("Sem rede");
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);

  // Uma jogada inteira sem rede: compra e descarta
  const deck = page.getByRole("button", { name: /baralho/i });
  await expect(deck).toBeVisible({ timeout: 15_000 });
  const discard = page.getByRole("button", { name: "Descartar", exact: true });
  for (let i = 0; i < 40 && !(await discard.isVisible()); i++) {
    await dismissOverlays(page);
    if (await deck.isEnabled({ timeout: 1000 }).catch(() => false)) await deck.click({ timeout: 1500 }).catch(() => undefined);
    await page.waitForTimeout(300);
  }
  await discard.click();
  await expect(page.getByText(/Rodada/)).toBeVisible();

  // Recarregar a partida sem rede também funciona
  await page.reload();
  await expect(page.getByRole("button", { name: /baralho/i })).toBeVisible({ timeout: 15_000 });
});
