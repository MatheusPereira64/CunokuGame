import { expect, test } from "@playwright/test";
import { createOnlineRoom, gameOverDialog, joinRoom, newPlayer, playStep } from "./helpers";

test("partida online com espectador até o fim e revanche", async ({ browser }) => {
  const ana = await newPlayer(browser);
  const bia = await newPlayer(browser);
  const caio = await newPlayer(browser);

  const code = await createOnlineRoom(ana.page, "Ana");
  await joinRoom(bia.page, code, "Bia");
  await expect(ana.page.getByText(/JOGADORES \(2/i)).toBeVisible();

  // Espectador: entra pelo link de assistir e não ocupa vaga
  await caio.page.goto(`/game/${code}?watch=1`);
  await expect(caio.page.getByText("Aguardando jogadores")).toBeVisible();
  await expect(ana.page.getByText(/JOGADORES \(2/i)).toBeVisible();

  await ana.page.getByRole("button", { name: /Iniciar jogo/ }).click();

  // O espectador vê a mesa com o selo, sem nada para jogar
  await expect(caio.page.getByRole("button", { name: /BARALHO/ })).toBeVisible({ timeout: 15_000 });
  await expect(caio.page.getByText("Assistindo")).toBeVisible();
  await expect(caio.page.getByRole("button", { name: "Descartar", exact: true })).toBeHidden();

  // Ana declara Cunoku assim que puder; Bia só compra e descarta
  const over = gameOverDialog(ana.page);
  for (let i = 0; i < 900 && !(await over.isVisible()); i++) {
    await playStep(ana.page, true);
    await playStep(bia.page);
    await ana.page.waitForTimeout(250);
  }
  await expect(over).toBeVisible();
  await expect(gameOverDialog(bia.page)).toBeVisible();
  await expect(caio.page.getByText("Fim de Jogo", { exact: true }).first()).toBeVisible();

  // Quem assiste não recomeça a mesa dos outros
  await caio.page.keyboard.press("Escape");
  const caioBar = caio.page.getByRole("region", { name: "Fim de Jogo" });
  await expect(caioBar.getByRole("button", { name: "Ver resultado" })).toBeVisible();
  await expect(caioBar.getByRole("button", { name: "Jogar de novo" })).toHaveCount(0);

  // Revanche pela barra da mesa: a nova partida começa para os dois jogadores
  await bia.page.keyboard.press("Escape");
  await bia.page.getByRole("region", { name: "Fim de Jogo" }).getByRole("button", { name: "Jogar de novo" }).click();
  await expect(ana.page.getByText(/Rodada 1\b/)).toBeVisible();
  await expect(bia.page.getByText(/Rodada 1\b/)).toBeVisible();

  expect([...ana.errors, ...bia.errors, ...caio.errors]).toEqual([]);
});

test("quem cai volta para o mesmo assento", async ({ browser }) => {
  const ana = await newPlayer(browser);
  const bia = await newPlayer(browser);

  const code = await createOnlineRoom(ana.page, "Ana");
  await joinRoom(bia.page, code, "Bia");
  await ana.page.getByRole("button", { name: /Iniciar jogo/ }).click();
  await expect(bia.page.getByRole("button", { name: /BARALHO/ })).toBeVisible({ timeout: 15_000 });

  // Bia fecha o jogo: a mesa da Ana mostra que ela caiu
  const biaUrl = bia.page.url();
  const biaContext = bia.page.context();
  await bia.page.close();
  await expect(ana.page.getByText(/Caiu ·|Fora da partida/)).toBeVisible({ timeout: 20_000 });

  // Abre de novo pelo mesmo endereço: volta para o assento e o aviso some
  const back = await biaContext.newPage();
  await back.goto(biaUrl);
  await expect(back.getByRole("button", { name: /BARALHO/ })).toBeVisible({ timeout: 15_000 });
  await expect(back.getByText("Aguardando jogadores")).toBeHidden();
  await expect(ana.page.getByText(/Caiu ·|Fora da partida/)).toBeHidden({ timeout: 15_000 });
  // O nome do assento continua o mesmo, mesmo sem o nome guardado na aba nova
  await expect(back.getByText("Bia", { exact: true }).first()).toBeVisible();
  await expect(ana.page.getByText("Bia", { exact: true }).first()).toBeVisible();
  await expect(ana.page.getByText(/^Player /)).toHaveCount(0);
  expect(ana.errors).toEqual([]);
});
