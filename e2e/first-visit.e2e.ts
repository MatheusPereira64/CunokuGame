import { devices, expect, test, type Browser } from "@playwright/test";

const RELEASE = {
  tag_name: "v0.0.1",
  assets: [
    { name: "Cunoku.apk", browser_download_url: "https://example.com/Cunoku.apk" },
    { name: "Cunoku.ipa", browser_download_url: "https://example.com/Cunoku.ipa" },
  ],
};

/** Celular sem o convite adiado dos outros testes, com uma release de mentira no lugar do GitHub. */
async function phone(browser: Browser, device: "Pixel 5" | "iPhone 13", gamesPlayed: number, steps: string[] = []) {
  const { defaultBrowserType: _engine, ...settings } = devices[device];
  const context = await browser.newContext({ ...settings, locale: "pt-BR" });
  await context.route("https://api.github.com/**", (route) => route.fulfill({ json: RELEASE }));
  if (gamesPlayed > 0) {
    await context.addInitScript((games) => {
      localStorage.setItem("cunoku_player_profile", JSON.stringify({ displayName: "Ana", stats: { gamesPlayed: games } }));
    }, gamesPlayed);
  }
  const page = await context.newPage();
  page.on("request", (req) => {
    if (req.url().endsWith("/api/rank/metrics/usage")) steps.push(...req.postDataJSON().events.map((u: { event: string }) => u.event));
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Jogar Contra Bots" })).toBeVisible();
  return page;
}

test("visitante novo: nenhum convite por cima e um toque leva ao tutorial", async ({ browser }) => {
  const steps: string[] = [];
  const page = await phone(browser, "Pixel 5", 0, steps);
  // O convite antigo aparecia 2,5 s depois de abrir
  await page.waitForTimeout(3500);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Aprender jogando" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);
  await page.setViewportSize({ width: 851, height: 393 });
  await expect(page.getByRole("status").filter({ hasText: /Tutorial ·/ })).toContainText("Toque no BARALHO", { timeout: 15_000 });

  // Botão da jogada do tamanho do dedo: já foi de 22 px de altura no celular
  await page.getByRole("button", { name: /baralho/i }).click();
  const discard = page.getByRole("button", { name: "Descartar", exact: true });
  await expect(discard).toBeVisible();
  await expect.poll(async () => Math.round((await discard.boundingBox())?.height ?? 0)).toBeGreaterThanOrEqual(44);
  // A medição anônima conta o novato e o começo do tutorial, uma vez cada
  expect(steps).toEqual(["new", "day", "tutorial.start"]);
  await page.context().close();
});

test("depois da primeira partida o Android recebe o convite do APK, e o tutorial sai do topo", async ({ browser }) => {
  const page = await phone(browser, "Pixel 5", 1);
  await expect(page.getByRole("button", { name: "Aprender jogando" })).toHaveCount(0);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Baixar para Android (APK)" })).toBeVisible({ timeout: 10_000 });
  await dialog.getByRole("button", { name: "Agora não" }).click();
  await page.reload();
  await page.waitForTimeout(3500);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.context().close();
});

test("no iPhone o convite ensina a pôr na tela de início, sem falar de IPA", async ({ browser }) => {
  const page = await phone(browser, "iPhone 13", 1);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Adicionar à Tela de Início/)).toBeVisible({ timeout: 10_000 });
  await expect(dialog.getByText(/IPA/)).toHaveCount(0);
  await page.context().close();
});

test("o convite do app não aparece por cima de uma janela já aberta", async ({ browser }) => {
  const page = await phone(browser, "Pixel 5", 1);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.waitForTimeout(3500);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Baixar para Android (APK)" })).toHaveCount(0);
  await page.context().close();
});

test("link de convite: título da sala certo e nome opcional", async ({ browser }) => {
  const page = await phone(browser, "Pixel 5", 0);
  await page.goto("/join/ABCD");
  await expect(page.getByRole("heading", { name: "Convite para a mesa" })).toBeVisible();
  await expect(page.getByLabel("Seu nome (opcional)")).toHaveAttribute("placeholder", /^\S+ \d{2}$/);
  await page.context().close();
});

test("entrar em uma sala: dá para só assistir com o celular em pé", async ({ browser }) => {
  const page = await phone(browser, "Pixel 5", 0);
  await page.getByRole("button", { name: "Entrar em uma Sala" }).click();
  await page.getByLabel("Código da Sala").fill("ABCD");
  await page.getByRole("button", { name: "Só assistir" }).click();
  await expect(page).toHaveURL(/\/game\/ABCD\?watch=1/);
  await page.context().close();
});
