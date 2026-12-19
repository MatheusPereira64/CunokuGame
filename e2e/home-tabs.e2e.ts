import { expect, test } from "./fixtures";

const tab = (page: import("@playwright/test").Page, name: string) =>
  page.getByRole("navigation").getByRole("button", { name, exact: true });

test("menu inicial em abas: jogar, social, coleção e perfil", async ({ page }) => {
  await page.goto("/");
  // Jogar: só o que começa uma partida, e as regras continuam à mão
  await expect(page.getByRole("button", { name: "Regras", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Desafio Diário/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Liga" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Álbum de bots/ })).toHaveCount(0);
  await expect(tab(page, "Jogar")).toHaveAttribute("aria-current", "page");

  await tab(page, "Social").click();
  await expect(page).toHaveURL(/\?tab=social$/);
  for (const name of ["Liga", "Amigos", "Ranking", "Histórico"]) await expect(page.getByRole("button", { name })).toBeVisible();
  await page.getByRole("button", { name: "Histórico" }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Histórico" })).toBeVisible();
  await page.keyboard.press("Escape");

  await tab(page, "Coleção").click();
  await page.getByRole("button", { name: /Álbum de bots/ }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Álbum de bots" })).toBeVisible();
  await page.keyboard.press("Escape");
  for (const name of ["Desafios da semana", "Verso e tapete"]) await expect(page.getByRole("button", { name })).toBeVisible();

  await tab(page, "Perfil").click();
  await expect(page.getByRole("button", { name: "Editar perfil e conta" })).toBeVisible();

  // Trocar de aba não empilha histórico: o voltar do celular leva direto ao Jogar
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Criar Nova Partida" })).toBeVisible();
});

test("engrenagem do menu abre som e acessibilidade como submenus", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Configurações", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Som" }).click();
  await expect(dialog.getByRole("heading", { name: "Som" })).toBeVisible();
  await expect(dialog.getByText("Volume da música")).toBeVisible();
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await dialog.getByRole("button", { name: "Acessibilidade" }).click();
  await dialog.getByRole("switch", { name: "Modo daltônico" }).click();
  await expect(page.locator("html")).toHaveClass(/four-color/);
});

test("quem tenta jogar sem nome é levado ao perfil", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Fila rápida" }).click();
  await page.getByRole("button", { name: "Entrar na fila" }).click();
  await expect(page.getByText("Toque aqui para criar seu nome")).toBeVisible();

  await tab(page, "Perfil").click();
  await page.getByRole("button", { name: "Editar perfil e conta" }).click();
  await page.getByLabel("Nome padrão").fill("Ana");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("Ana", { exact: true })).toBeVisible();
  await expect(page.getByText("Toque aqui para criar seu nome")).toHaveCount(0);
});
