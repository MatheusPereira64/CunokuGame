import { expect, test } from "./fixtures";
import { dismissOverlays } from "./helpers";

const offer = "Mesa de Natal";

test("a mesa de Natal chega sozinha em 22/12, neva e sai depois do dia 31", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-12-21T23:00:00"));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Criar Nova Partida" })).toBeVisible();
  await expect(page.getByText(offer, { exact: true })).toBeHidden();

  await page.clock.setFixedTime(new Date("2027-12-22T00:01:00"));
  await page.reload();
  await expect(page.getByText(offer, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Usar", exact: true }).click();
  await expect(page.getByText("Mesa de Natal pronta", { exact: true })).toBeVisible();
  await expect(page.getByText(offer, { exact: true })).toBeHidden();

  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  await expect(page.locator(".felt-table.felt-natal")).toBeVisible();
  await expect(page.getByTestId("snowfall")).toBeVisible();
  await dismissOverlays(page);
  if (process.env.LAYOUT_SHOTS) await page.screenshot({ path: `${process.env.LAYOUT_SHOTS}/natal-desktop.png` });

  // A neve sai pelo interruptor, sem tirar o tapete
  await page.getByRole("button", { name: "Verso e tapete" }).click();
  await page.getByRole("switch", { name: "Neve caindo" }).click();
  await expect(page.getByTestId("snowfall")).toHaveCount(0);
  await expect(page.locator(".felt-table.felt-natal")).toHaveCount(1);
  await page.getByRole("switch", { name: "Neve caindo" }).click();
  await page.keyboard.press("Escape");

  // Quem pede menos movimento no aparelho não vê neve
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.getByTestId("snowfall")).toBeHidden();
  await page.emulateMedia({ reducedMotion: null });
  await expect(page.getByTestId("snowfall")).toBeVisible();

  await page.clock.setFixedTime(new Date("2028-01-01T00:01:00"));
  await page.reload();
  await expect(page.locator(".felt-table.felt-tatami")).toBeVisible();
  await expect(page.getByTestId("snowfall")).toHaveCount(0);
});
