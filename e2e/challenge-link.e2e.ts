import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { dismissOverlays, gameOverDialog, newPlayer } from "./helpers";

/** Cartas da partida aberta, sem os ids (que mudam a cada partida). */
function readTable(page: Page) {
  return page.evaluate(() => {
    const id = new URLSearchParams(location.search).get("player")!;
    const s = JSON.parse(sessionStorage.getItem(`offline_game_${id}`)!);
    const faces = (cards: { rank: string; suit: string }[]) => cards.map((c) => c.rank + c.suit).join(" ");
    return { deck: faces(s.deck), hands: s.players.map((p: any) => faces(p.hand)), bots: s.players.filter((p: any) => p.isBot).map((p: any) => p.botId) };
  });
}

/** Leva a partida para a última jogada da rodada final, com a sua mão valendo `value`, e joga. */
async function finishWith(page: Page, value: number) {
  await page.evaluate((v) => {
    const id = new URLSearchParams(location.search).get("player")!;
    const key = `offline_game_${id}`;
    const s = JSON.parse(sessionStorage.getItem(key)!);
    s.players[0].hand = s.players[0].hand.slice(0, 1).map((c: any) => ({ ...c, rank: String(v), value: v }));
    Object.assign(s, { round: 8, isFinalRound: true, finalRoundDeclarerId: s.players[1].id, finalRoundsLeft: 1, declaredRound: 6 });
    sessionStorage.setItem(key, JSON.stringify(s));
  }, value);
  await page.reload();
  await dismissOverlays(page);
  await page.getByRole("button", { name: /baralho/i }).click();
  await page.getByRole("button", { name: "Descartar", exact: true }).click();
  await expect(gameOverDialog(page)).toBeVisible();
}

test("desafia um amigo: ele recebe as mesmas cartas e bots, e vê se bateu a pontuação", async ({ page, browser }) => {
  // Sem janela de compartilhar: o desafio vai para a área de transferência
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text: string) => void ((window as any).copied = text) } });
  });
  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByLabel("Seu nome (opcional)").fill("Ana");
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page.getByText(/Rodada 1\b/)).toBeVisible();
  const original = await readTable(page);

  await finishWith(page, 4);
  if (process.env.LAYOUT_SHOTS) await page.screenshot({ path: `${process.env.LAYOUT_SHOTS}/fim-desktop.png` });
  await page.getByRole("button", { name: "Desafiar amigo" }).click();
  await expect(page.getByText("Desafio copiado", { exact: true })).toBeVisible();
  const text: string = await page.evaluate(() => (window as any).copied);
  expect(text).toContain("foi 4.");
  expect(text).not.toContain("Ana");
  const url = /https?:\/\/\S+\/desafio\/\S+/.exec(text)![0];

  const friend = await newPlayer(browser);
  await friend.page.goto(url);
  await dismissOverlays(friend.page);
  await expect(friend.page.getByTestId("challenge-goal")).toHaveText("4");
  if (process.env.LAYOUT_SHOTS) await friend.page.screenshot({ path: `${process.env.LAYOUT_SHOTS}/desafio-desktop.png` });
  await friend.page.getByLabel("Seu nome (opcional)").fill("Bia");
  await friend.page.getByRole("button", { name: "Aceitar desafio" }).click();
  await expect(friend.page.getByText(/Rodada 1\b/)).toBeVisible();
  expect(await readTable(friend.page)).toEqual(original);

  await finishWith(friend.page, 3);
  await expect(friend.page.getByTestId("challenge-result")).toContainText("Você bateu o desafio!");
  await expect(friend.page.getByTestId("challenge-result")).toContainText("Você: 3 · Seu amigo: 4");

  // Celular deitado: o painel com quatro botões continua inteiro na tela
  await friend.page.setViewportSize({ width: 740, height: 360 });
  if (process.env.LAYOUT_SHOTS) await friend.page.screenshot({ path: `${process.env.LAYOUT_SHOTS}/fim-celular.png` });
  const row = await Promise.all(
    ["Jogar de novo", "Desafiar amigo", "Compartilhar resultado", "Voltar ao Menu"].map(async (name) => (await friend.page.getByRole("dialog").getByRole("button", { name, exact: true }).boundingBox())!),
  );
  expect(new Set(row.map((b) => Math.round(b.y))).size, "botões em uma linha só").toBe(1);
  await friend.page.getByRole("dialog").getByRole("button", { name: "Voltar ao Menu" }).scrollIntoViewIfNeeded();
  if (process.env.LAYOUT_SHOTS) await friend.page.screenshot({ path: `${process.env.LAYOUT_SHOTS}/fim-celular-2.png` });
  expect(friend.errors).toEqual([]);
  await friend.page.context().close();
});

test("link de desafio quebrado explica o que houve e volta ao início", async ({ page }) => {
  await page.goto("/desafio/abc123");
  await dismissOverlays(page);
  await expect(page.getByRole("heading", { name: "Este desafio não abriu" })).toBeVisible();
  await page.getByRole("button", { name: /Voltar/ }).click();
  await expect(page.getByRole("button", { name: "Criar Nova Partida" })).toBeVisible();
});
