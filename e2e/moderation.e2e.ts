import type { Page } from "@playwright/test";
import type { AdminOverview } from "../shared/adminService";
import { expect, test } from "./fixtures";
import { summarizeUsage } from "../shared/usageMetrics";
import { createOnlineRoom, dismissOverlays, joinRoom, newPlayer } from "./helpers";

test("nome ofensivo é recusado; na mesa dá para denunciar e bloquear", async ({ browser }) => {
  const ana = await newPlayer(browser);
  const bia = await newPlayer(browser);
  const code = await createOnlineRoom(ana.page, "Ana");

  await bia.page.goto(`/join/${code}`);
  await dismissOverlays(bia.page);
  await bia.page.getByLabel("Seu nome (opcional)").fill("C4r4lho");
  await bia.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(bia.page.getByText("Esse nome não pode ser usado. Escolha outro.").first()).toBeVisible();
  expect(bia.page.url()).toContain("/join/");

  await joinRoom(bia.page, code, "Bia");
  await expect(ana.page.getByText("Bia", { exact: true }).first()).toBeVisible();
  await ana.page.getByRole("button", { name: "Configurações" }).click();
  await ana.page.getByRole("button", { name: "Denunciar Bia" }).click();
  await ana.page.getByRole("button", { name: "Nome ofensivo" }).click();
  // Sem banco de dados (como aqui) a denúncia não é gravada, e o jogo avisa em vez de agradecer
  await expect(ana.page.getByText(/Denúncia enviada|Não deu para enviar a denúncia/).first()).toBeVisible();

  await ana.page.getByRole("button", { name: "Bloquear Bia" }).click();
  await ana.page.getByRole("button", { name: "Bloquear mesmo assim" }).click();
  // O primeiro Esc pode fechar só o aviso "Jogador bloqueado"
  await expect(async () => {
    await ana.page.keyboard.press("Escape");
    await expect(ana.page.getByRole("dialog", { name: "Configurações" })).toBeHidden({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await expect(ana.page.getByText("Bia", { exact: true })).toHaveCount(0);
  await expect(ana.page.getByText("Bloqueado", { exact: true }).first()).toBeVisible();

  // Começou a partida e recarregou: continua sem o nome. Para Bia nada muda
  await ana.page.getByRole("button", { name: /Iniciar jogo/ }).click();
  await expect(ana.page.getByRole("button", { name: /baralho/i })).toBeVisible({ timeout: 15_000 });
  await ana.page.reload();
  await expect(ana.page.getByText("Bloqueado", { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(ana.page.getByText("Bia", { exact: true })).toHaveCount(0);
  await expect(bia.page.getByText("Ana", { exact: true }).first()).toBeVisible();
  expect([...ana.errors, ...bia.errors]).toEqual([]);
});

test("suporte abre pela engrenagem e o cadastro pede a idade", async ({ page }) => {
  await page.goto("/suporte");
  await expect(page.getByRole("heading", { name: "Suporte" })).toBeVisible();
  await expect(page.getByText("Denunciar ou bloquear alguém")).toBeVisible();
  await page.goto("/");
  await dismissOverlays(page);
  await page.getByRole("button", { name: "Configurações" }).click();
  await page.getByRole("button", { name: "Suporte" }).click();
  await expect(page).toHaveURL(/\/suporte$/);
});

// Nada aqui demora: se travar, falha logo em vez de esperar o limite da partida inteira
test.describe.configure({ timeout: 60_000 });

/** Sem banco nos testes: a sessão e as respostas da conta são simuladas. As regras estão em shared/moderationService.test.ts */
async function mockAccount(page: Page, answers: Record<string, unknown>) {
  await page.addInitScript(() => {
    localStorage.setItem("cunoku_rank_token", "teste");
    localStorage.setItem("cunoku_rank_player_id", "p1");
  });
  const sent: { path: string; body: unknown }[] = [];
  await page.route("**/api/rank/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/rank/", "");
    if (route.request().method() === "POST" && path.startsWith("moderation/")) sent.push({ path, body: route.request().postDataJSON() });
    if (path in answers) return route.fulfill({ json: answers[path] });
    return route.fulfill({ status: 200, json: { ok: true } });
  });
  return sent;
}

test("denuncia e bloqueia pelo perfil público", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const profile = {
    nickname: "bia", displayName: "Bia", iconId: "heart", accent: "red", frameId: "none", titleId: "none", bannerId: "default",
    wins: 3, gamesPlayed: 9, bestScore: 2, rank: "bronze", position: 4, achievements: [],
  };
  const sent = await mockAccount(page, { "profile/bia": { profile } });
  await page.goto("/p/bia");
  await page.getByRole("button", { name: "Denunciar @bia" }).click();
  await page.getByRole("button", { name: "Trapaça" }).click();
  await expect(page.getByText("Denúncia enviada. Obrigado por avisar!").first()).toBeVisible();
  await page.getByRole("button", { name: "Bloquear @bia" }).click();
  await page.getByRole("button", { name: "Bloquear mesmo assim" }).click();
  await expect(page.getByRole("button", { name: "Bloquear @bia" })).toBeDisabled();
  expect(sent).toEqual([
    { path: "moderation/report", body: { nickname: "bia", reason: "cheating" } },
    { path: "moderation/block", body: { nickname: "bia" } },
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("painel mostra as denúncias e só age no segundo toque", async ({ page }) => {
  const targets = [
    { kind: "account", targetKey: "p2", reportedName: "Nome Ruim", currentName: "Bia", nickname: "bia", suspended: false, count: 3, reasons: { name: 2, behavior: 1 }, lastAt: new Date().toISOString() },
    { kind: "guest", targetKey: "ABCD:x", reportedName: "Visita", currentName: null, nickname: null, suspended: false, count: 1, reasons: { other: 1 }, lastAt: null },
  ];
  const overview: AdminOverview = {
    accounts: { total: 2, withNickname: 2, withEmail: 1, newThisWeek: 0, seenThisWeek: 1, onlineNow: 0 },
    pushDevices: 0,
    clubs: 0,
    reports: 2,
    rooms: { waiting: 0, playing: 0 },
    metrics: { days: 30, totals: {}, perDay: [] },
    usage: summarizeUsage([], 30, new Date()),
  };
  const sent = await mockAccount(page, {
    "admin/check": { admin: true, playerId: "p1" },
    "admin/overview": overview,
    "moderation/reports": { targets },
  });
  await page.goto("/admin");
  await page.getByRole("tab", { name: "Denúncias" }).click();
  await expect(page.getByText("Nome ofensivo (2) · Mau comportamento (1)")).toBeVisible();
  await expect(page.getByText("Na denúncia: Nome Ruim")).toBeVisible();
  // Quem joga sem conta não tem o que suspender
  await expect(page.getByRole("button", { name: "Suspender a conta" })).toHaveCount(1);
  await page.getByRole("button", { name: "Suspender a conta" }).click();
  expect(sent).toEqual([]);
  await page.getByRole("button", { name: "Toque de novo para confirmar" }).click();
  await expect.poll(() => sent).toEqual([{ path: "moderation/decide", body: { action: "suspend", kind: "account", targetKey: "p2" } }]);
});

test("cadastro só segue com a idade confirmada", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (req) => calls.push(new URL(req.url()).pathname));
  await page.goto("/?tab=profile");
  await dismissOverlays(page);
  await page.getByRole("button", { name: /Editar perfil e conta/ }).click();
  await page.getByRole("button", { name: /conta/i }).last().click();
  await page.getByLabel("E-mail").fill("ana@teste.dev");
  await page.getByLabel("Senha").fill("senha-de-teste");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await expect(page.getByText(/é preciso ter 16 anos ou mais/)).toBeVisible();
  expect(calls).not.toContain("/api/rank/register");
  await page.getByLabel("Tenho 16 anos ou mais").check();
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await expect.poll(() => calls).toContain("/api/rank/register");
});
