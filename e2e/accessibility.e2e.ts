import { expect, test } from "./fixtures";
import { dismissOverlays, playStep } from "./helpers";

/** Abre a janela de partida contra bots, com o nome preenchido. */
async function openBotsDialog(page: import("@playwright/test").Page) {
  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByPlaceholder("Digite seu nome...").fill("E2E");
}

test("cartas com nome para leitor de tela, modo daltônico e menos movimento", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  // Opções já ligadas, como se o jogador tivesse marcado no visual da mesa
  await page.addInitScript(() => localStorage.setItem("cunoku_a11y", JSON.stringify({ colorblind: true, reduceMotion: true })));

  await openBotsDialog(page);
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);
  await dismissOverlays(page);

  const html = page.locator("html");
  await expect(html).toHaveClass(/four-color/);
  await expect(html).toHaveClass(/reduce-motion/);

  // A mão é lida carta por carta, com o que o jogador sabe dela
  await expect(page.getByRole("button", { name: /^Sua carta 1: / }).first()).toBeVisible({ timeout: 15_000 });
  // O anunciador diz de quem é a vez
  await expect(page.locator("[aria-live=polite]").filter({ hasText: /^(Sua vez|Vez de .+)$/ }).first()).toBeAttached({ timeout: 15_000 });
  // Na nossa vez, o baralho diz o que faz
  await expect(page.getByRole("button", { name: "Comprar do baralho" })).toBeVisible({ timeout: 15_000 });
  expect(errors).toEqual([]);
});

test("fechar no meio deixa a partida contra bots para continuar", async ({ page }) => {
  await openBotsDialog(page);
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);
  // Uma jogada nossa, para a partida ter andado
  for (let i = 0; i < 20 && !(await page.getByRole("button", { name: "Descartar", exact: true }).isVisible()); i++) {
    await playStep(page);
    await page.waitForTimeout(300);
  }
  const playedUrl = page.url();

  // Volta ao menu: o botão de continuar aparece com a rodada
  await page.goto("/");
  await dismissOverlays(page);
  const resume = page.getByRole("button", { name: /^Continuar partida contra bots, Rodada \d+/ });
  await expect(resume).toBeVisible();
  await resume.click();
  await expect(page).toHaveURL(playedUrl);
  await expect(page.getByRole("button", { name: /^Sua carta 1: / }).first()).toBeVisible({ timeout: 15_000 });
});

test("Reflexo: bots que jogam como você", async ({ page }) => {
  await openBotsDialog(page);
  await page.locator("#botDifficulty").click();
  await page.getByRole("option", { name: "Reflexo (joga como você)" }).click();
  // Sem jogadas contadas ainda: avisa que está aprendendo
  await expect(page.getByTestId("mirror-hint")).toContainText("ainda está aprendendo");
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);
  await dismissOverlays(page);
  await expect(page.getByText("Reflexo", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
});

test("volume, configurações e desafios ficam em menus separados na mesa", async ({ page }) => {
  await openBotsDialog(page);
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);
  await dismissOverlays(page);

  // O volume mostra só o som
  await page.getByRole("button", { name: "Ajustar volume" }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Som" })).toBeVisible();
  await expect(dialog.getByText("Modo daltônico")).toHaveCount(0);
  await expect(dialog.getByText("Desafios da semana")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // A engrenagem liga o modo daltônico
  await page.getByRole("button", { name: "Configurações" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("switch", { name: "Modo daltônico" }).click();
  await expect(page.locator("html")).toHaveClass(/four-color/);
  await page.keyboard.press("Escape");

  // Os desafios têm o próprio ícone
  await page.getByRole("button", { name: "Desafios da semana" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Desafios da semana" })).toBeVisible();
});
