import { expect, type Browser, type Page } from "@playwright/test";
import { QUIET_APP_SCRIPT } from "./fixtures";

/** Fecha o convite do app e as dicas de primeira partida, que cobririam a mesa. */
export async function dismissOverlays(page: Page) {
  for (const name of ["Agora não", "Pular", "Não mostrar dicas", "Entendi"]) {
    const button = page.getByRole("button", { name, exact: true });
    // Limite curto: uma dica atrás do painel de fim de jogo não pode prender o teste
    if (await button.isVisible().catch(() => false)) await button.click({ timeout: 1500 }).catch(() => undefined);
  }
}

/** Uma jogada simples: com carta na mão descarta, senão compra do baralho. Com `declare`, chama Cunoku assim que der. */
export async function playStep(page: Page, declare = false) {
  await dismissOverlays(page);
  if (declare) {
    const cunoku = page.getByRole("button", { name: "CUNOKU", exact: true });
    if (await cunoku.isVisible().catch(() => false)) return cunoku.click({ timeout: 1500 }).catch(() => undefined);
  }
  const discard = page.getByRole("button", { name: "Descartar", exact: true });
  if (await discard.isVisible().catch(() => false)) return discard.click({ timeout: 1500 }).catch(() => undefined);
  const deck = page.getByRole("button", { name: /baralho/i });
  // Com limite: se a partida acaba no meio da jogada, o modal de fim esconde o baralho da árvore
  // de acessibilidade e isEnabled sem limite ficaria esperando para sempre
  if (await deck.isEnabled({ timeout: 1000 }).catch(() => false)) await deck.click({ timeout: 1500 }).catch(() => undefined);
}

export function gameOverDialog(page: Page) {
  // Pelo título visível do painel: com outra camada aberta por cima, o painel fica fora da árvore de
  // acessibilidade (aria-hidden) e a busca por papel "dialog" deixava de achá-lo
  return page.locator("[role=dialog] h2", { hasText: "Fim de Jogo" });
}

/** Página nova em um contexto próprio: cada jogador com o seu armazenamento, como aparelhos diferentes. */
export async function newPlayer(browser: Browser): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript(QUIET_APP_SCRIPT);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return { page, errors };
}

/** Cria uma sala online e devolve o código. */
export async function createOnlineRoom(page: Page, name: string): Promise<string> {
  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Criar Nova Partida" }).click();
  await page.getByRole("button", { name: /Servidor online/ }).click();
  await page.locator("input").first().fill(name);
  await page.getByRole("button", { name: "Criar Sala" }).click();
  await page.waitForURL(/\/game\/[A-Z0-9]{4}/);
  return /\/game\/([A-Z0-9]{4})/.exec(page.url())![1]!;
}

/** Entra na sala pelo link de convite. */
export async function joinRoom(page: Page, code: string, name: string) {
  await page.goto(`/join/${code}`);
  await dismissOverlays(page);
  await page.getByPlaceholder("Digite seu nome...").fill(name);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL(new RegExp(`/game/${code}`));
  await expect(page.getByText("Aguardando jogadores")).toBeVisible();
}
