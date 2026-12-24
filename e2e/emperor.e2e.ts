import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { dismissOverlays, playStep } from "./helpers";

/** Abre um desafio com estes bots: é o jeito de escolher quem vem para a mesa. */
async function playAgainst(page: Page, bots: string[]) {
  const code = Buffer.from(JSON.stringify([1, "imperador0001", 4, "hard", bots, 3, [], 0])).toString("base64url");
  await page.goto(`/desafio/${code}`);
  await dismissOverlays(page);
  await page.getByLabel("Seu nome (opcional)").fill("Ana");
  await page.getByRole("button", { name: "Aceitar desafio" }).click();
  await expect(page.getByText(/Rodada 1\b/)).toBeVisible();
}

/** Músicas pedidas ao servidor. */
function watchMusic(page: Page): string[] {
  const files: string[] = [];
  page.on("request", (req) => {
    const file = /soundtrack\/([^/?]+\.mp3)/.exec(req.url())?.[1];
    if (file && file !== "menu.mp3") files.push(file);
  });
  return files;
}

test("contra o Imperador toca a música dele, e os bots reagem às jogadas", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  // Sorteio sempre favorável: os bots comentam tudo o que podem
  await page.addInitScript(() => void (Math.random = () => 0));
  const music = watchMusic(page);

  await playAgainst(page, ["imperador"]);
  await expect(page.getByText("Imperador Han").first()).toBeVisible();
  const said = page.getByRole("status").filter({ hasText: "O trono do dragão espera." });
  await expect(said).toBeVisible();
  if (process.env.LAYOUT_SHOTS) await page.screenshot({ path: `${process.env.LAYOUT_SHOTS}/imperador.png` });
  await playStep(page);
  await expect.poll(() => music.length).toBeGreaterThan(0);
  expect(music.every((file) => file.startsWith("bot-imperador-")), music.join()).toBe(true);
  expect(errors).toEqual([]);
});

test("sem o Imperador, a música dele não toca", async ({ page }) => {
  const music = watchMusic(page);
  await playAgainst(page, ["rainha"]);
  await playStep(page);
  await expect.poll(() => music.length).toBeGreaterThan(0);
  expect(music.every((file) => file.startsWith("match-")), music.join()).toBe(true);
});
