import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createOnlineRoom, dismissOverlays, joinRoom, newPlayer } from "./helpers";

test.describe.configure({ timeout: 90_000 });

type SoundWindow = Window & { powerSounds?: string[]; penaltySounds?: number };

/** Anota cada som de poder pedido pela mesa. O servidor de desenvolvimento entrega o mesmo módulo que o jogo usa. */
async function recordPowerSounds(page: Page) {
  await page.evaluate(async () => {
    const path = "/src/utils/audioManager.ts";
    const { audioManager } = await import(/* @vite-ignore */ path);
    const heard: string[] = ((window as SoundWindow).powerSounds = []);
    (window as SoundWindow).penaltySounds = 0;
    const penalty = audioManager.playPenalty.bind(audioManager);
    audioManager.playPenalty = () => {
      (window as SoundWindow).penaltySounds! += 1;
      penalty();
    };
    const play = audioManager.playPower.bind(audioManager);
    audioManager.playPower = (kind: string, delay?: number) => {
      heard.push(kind);
      play(kind, delay);
    };
  });
}
const heardBy = (page: Page) => page.evaluate(() => (window as SoundWindow).powerSounds ?? []);

const ability = (page: Page) => page.getByRole("button", { name: /^(Usar )?Habilidade$/ });
const deck = (page: Page) => page.getByRole("button", { name: /baralho/i });

/** Escolhe o primeiro alvo possível de um oponente e confirma. */
async function aimAndConfirm(page: Page, confirm: string) {
  const aim = page.getByRole("dialog");
  await aim.locator("button[aria-label]:enabled").first().click();
  await aim.getByRole("button", { name: confirm }).click();
}

for (const [rank, sound, confirm] of [
  ["3", "seal", "Selar"],
  ["A", "wind", "Embaralhar"],
  ["K", "king", "Revelar cartas"],
  ["Q", "queen", "Usar Rainha"],
  ["Joker", "joker", null],
] as const) {
  test(`som do poder: ${sound}`, async ({ page }) => {
    // Ao recarregar, o baralho inteiro vira a carta do poder em teste
    await page.addInitScript((value) => {
      const key = Object.keys(sessionStorage).find((k) => k.startsWith("offline_game_"));
      if (!key || sessionStorage.getItem("stacked")) return;
      const state = JSON.parse(sessionStorage.getItem(key)!);
      for (const card of state.deck) card.rank = value;
      sessionStorage.setItem(key, JSON.stringify(state));
      sessionStorage.setItem("stacked", "1");
    }, rank);
    await page.goto("/");
    await dismissOverlays(page);
    await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
    await page.getByRole("button", { name: "Iniciar Partida" }).click();
    await expect(deck(page)).toBeVisible();
    await page.reload();
    await recordPowerSounds(page);
    await expect(async () => {
      await dismissOverlays(page);
      await deck(page).click({ timeout: 1000 });
      await expect(ability(page)).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 45_000 });
    const before = (await heardBy(page)).filter((kind) => kind === sound).length;
    await ability(page).click();
    if (confirm) await aimAndConfirm(page, confirm);
    else await page.getByRole("button", { name: "Revelar todas" }).click();
    await expect.poll(async () => (await heardBy(page)).filter((kind) => kind === sound).length).toBeGreaterThan(before);
    if (sound !== "queen") return;
    // Aviso próprio: as cartas da Rainha não são punição
    await expect(page.getByText("Rainha!", { exact: true })).toBeVisible();
    // As cartas da Rainha não tocam o som de punição; só um descarte errado de um bot tocaria
    await page.waitForTimeout(1500);
    const { heard, wrong } = await page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((k) => k.startsWith("offline_game_"))!;
      const logs: string[] = JSON.parse(sessionStorage.getItem(key)!).logs;
      return { heard: (window as SoundWindow).penaltySounds!, wrong: logs.filter((line) => line.includes("carta errada! Compra")).length };
    });
    expect(heard).toBeLessThanOrEqual(wrong);
  });
}

test("online: os dois ouvem o poder, e só o alvo ouve o alerta", async ({ browser }) => {
  const ana = await newPlayer(browser);
  const bia = await newPlayer(browser);
  const code = await createOnlineRoom(ana.page, "Ana");
  await joinRoom(bia.page, code, "Bia");
  await ana.page.getByRole("button", { name: /Iniciar jogo/ }).click();
  await expect(deck(ana.page)).toBeVisible({ timeout: 15_000 });
  await expect(deck(bia.page)).toBeVisible({ timeout: 15_000 });
  await recordPowerSounds(ana.page);
  await recordPowerSounds(bia.page);

  // O baralho é sorteado no servidor: joga até sair um poder que mira o outro jogador
  let user: Page | null = null;
  const end = Date.now() + 70_000;
  while (!user && Date.now() < end) {
    for (const page of [ana.page, bia.page]) {
      await dismissOverlays(page);
      if (await deck(page).isEnabled().catch(() => false)) await deck(page).click({ timeout: 1000 }).catch(() => undefined);
      const discard = page.getByRole("button", { name: "Descartar", exact: true });
      if (!(await discard.waitFor({ timeout: 1500 }).then(() => true, () => false))) continue;
      if (await ability(page).isVisible()) {
        await ability(page).click();
        const wind = page.getByRole("dialog").getByRole("button", { name: "Embaralhar" });
        if (await wind.waitFor({ timeout: 800 }).then(() => true, () => false)) {
          await aimAndConfirm(page, "Embaralhar");
          user = page;
          break;
        }
        await page.getByRole("dialog").getByRole("button", { name: /Cancelar/ }).click({ timeout: 800 }).catch(() => page.keyboard.press("Escape"));
      }
      await discard.click({ timeout: 2000 }).catch(() => undefined);
    }
  }
  test.skip(!user, "Nenhum Ás ou 2 saiu do baralho nesta partida");
  const target = user === ana.page ? bia.page : ana.page;
  await expect.poll(() => heardBy(target)).toEqual(["wind", "alert"]);
  await expect.poll(() => heardBy(user!)).toEqual(["wind"]);
  expect([...ana.errors, ...bia.errors]).toEqual([]);
});
