import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createOnlineRoom, dismissOverlays, gameOverDialog, joinRoom, newPlayer, playStep } from "./helpers";

test.describe.configure({ timeout: 90_000 });

type SoundWindow = Window & { heard?: string[] };

/** Anota os sons pedidos pelo jogo. O servidor de desenvolvimento entrega o mesmo módulo que o jogo usa. */
async function recordSounds(page: Page) {
  await page.evaluate(async () => {
    const path = "/src/utils/audioManager.ts";
    const { audioManager } = await import(/* @vite-ignore */ path);
    const heard: string[] = ((window as SoundWindow).heard = []);
    const arcade = audioManager.playArcade.bind(audioManager);
    audioManager.playArcade = (kind: string, delay?: number) => {
      heard.push(kind);
      arcade(kind, delay);
    };
  });
}
const heardBy = (page: Page) => page.evaluate(() => (window as SoundWindow).heard ?? []);
const count = async (page: Page, kind: string) => (await heardBy(page)).filter((sound) => sound === kind).length;
const deck = (page: Page) => page.getByRole("button", { name: /baralho/i });

async function startBots(page: Page) {
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(deck(page)).toBeVisible();
}

test("botões e reações têm som; cartas não fazem clique", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await dismissOverlays(page);
  await recordSounds(page);
  await startBots(page);
  expect(await count(page, "button")).toBe(2);

  await expect(async () => {
    await dismissOverlays(page);
    await expect(deck(page)).toBeEnabled({ timeout: 500 });
  }).toPass({ timeout: 30_000 });
  const clicks = await count(page, "button");
  await deck(page).click();
  await expect(page.getByRole("button", { name: "Descartar", exact: true })).toBeVisible();
  expect(await count(page, "button")).toBe(clicks);

  await page.getByRole("button", { name: "Enviar emote ou frase" }).click();
  await page.getByRole("button", { name: "Bravo" }).click();
  await expect.poll(() => count(page, "strong")).toBeGreaterThan(0);
  // Só o botão que abre a lista clica; a reação tem o próprio som
  expect(await count(page, "button")).toBe(clicks + 1);
  expect(errors).toEqual([]);
});

test("vencer um bot novo toca o prêmio do álbum", async ({ page }) => {
  // Ao recarregar: falta só a volta final, um bot joga antes de mim e a minha mão é a menor
  await page.addInitScript(() => {
    const key = Object.keys(sessionStorage).find((k) => k.startsWith("offline_game_"));
    if (!key || sessionStorage.getItem("stacked")) return;
    const state = JSON.parse(sessionStorage.getItem(key)!);
    const me = state.players.findIndex((p: { isBot?: boolean }) => !p.isBot);
    const total = state.players.length;
    state.players.forEach((p: { hand: { rank: string; value?: number }[] }, i: number) => {
      p.hand = i === me ? p.hand.slice(0, 1) : p.hand;
      for (const card of p.hand) card.rank = i === me ? "A" : "10";
    });
    // Sem poder nenhum no baralho para a rodada correr igual sempre
    for (const card of state.deck) card.rank = "10";
    state.round = 7;
    state.isFinalRound = true;
    state.finalRoundsLeft = 1;
    state.currentPlayerIndex = (me + total - 1) % total;
    state.finalRoundDeclarerId = state.players[(me + total - 1) % total].id;
    state.turnPhase = "draw";
    state.drawnCard = null;
    sessionStorage.setItem(key, JSON.stringify(state));
    sessionStorage.setItem("stacked", "1");
  });
  await page.goto("/");
  await dismissOverlays(page);
  await startBots(page);
  await page.reload();
  await recordSounds(page);
  await expect(async () => {
    await playStep(page);
    await expect(gameOverDialog(page)).toBeVisible({ timeout: 800 });
  }).toPass({ timeout: 40_000 });
  await expect.poll(() => count(page, "album"), { timeout: 5000 }).toBe(1);
});

test("online: os dois ouvem a reação", async ({ browser }) => {
  const ana = await newPlayer(browser);
  const bia = await newPlayer(browser);
  const code = await createOnlineRoom(ana.page, "Ana");
  await joinRoom(bia.page, code, "Bia");
  await recordSounds(ana.page);
  await recordSounds(bia.page);
  await ana.page.getByRole("button", { name: /Iniciar jogo/ }).click();
  for (const { page } of [ana, bia]) await expect(deck(page)).toBeVisible({ timeout: 15_000 });
  await dismissOverlays(ana.page);
  await ana.page.getByRole("button", { name: "Enviar emote ou frase" }).click();
  await ana.page.getByRole("button", { name: "Triste" }).click();
  for (const { page } of [ana, bia]) await expect.poll(() => count(page, "sad")).toBe(1);
  expect([...ana.errors, ...bia.errors]).toEqual([]);
});
