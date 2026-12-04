import { expect, test } from "./fixtures";
import { dismissOverlays, gameOverDialog, playStep } from "./helpers";

test("torneio contra bots: regras escolhidas, pontos somados e próxima partida", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByPlaceholder("Digite seu nome...").fill("Ana");

  // Regras: 1 rodada final, torneio até 50 e sem o Rei
  await page.getByRole("button", { name: /Regras padrão/ }).click();
  await page.getByRole("button", { name: "1", exact: true }).click();
  await page.getByRole("button", { name: "Até 50 pts" }).click();
  await page.getByRole("button", { name: "Rei", exact: true }).click();
  await expect(page.getByText(/1 rodada\(s\) final\(is\) · 1 poder\(es\) desligado\(s\) · torneio até 50 pts/)).toBeVisible();
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page).toHaveURL(/\/game\/offline/);

  // Joga até o fim declarando Cunoku assim que der
  // Fim da partida: o topo da mesa e o painel mostram "Fim de Jogo"
  const ended = page.getByText("Fim de Jogo", { exact: true }).first();
  for (let i = 0; i < 900 && !(await ended.isVisible()); i++) {
    await playStep(page, true);
    await page.waitForTimeout(250);
  }
  const over = gameOverDialog(page);
  if (!(await over.isVisible())) await page.getByRole("button", { name: "Ver resultado" }).click();
  await expect(over).toBeVisible();

  const standings = page.getByRole("dialog").getByRole("region", { name: "Torneio" });
  await expect(standings).toContainText("Partida 1 · até 50 pts");
  const next = page.getByRole("dialog").getByRole("button", { name: /Próxima partida|Novo torneio/ });
  await expect(next).toBeVisible();

  // A próxima partida herda regras e a soma do torneio
  const firstUrl = page.url();
  await next.click();
  await expect(page).not.toHaveURL(firstUrl);
  const saved = await page.evaluate(() => {
    const id = new URLSearchParams(location.search).get("player");
    return JSON.parse(sessionStorage.getItem(`offline_game_${id}`) || "null");
  });
  expect(saved.rules).toMatchObject({ finalRounds: 1, powersOff: ["king"], tournamentTarget: 50 });
  expect(saved.tournament.target).toBe(50);
  expect(saved.tournament.match === 2 || saved.tournament.match === 1).toBe(true);
  expect(Object.keys(saved.tournament.totals).length > 0 || saved.tournament.match === 1).toBe(true);
  expect(errors).toEqual([]);
});
