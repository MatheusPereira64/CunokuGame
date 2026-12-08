import { expect, test } from "./fixtures";

test("painel de admin pede login e não mostra nada sem conta", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Painel do Cunoku" })).toBeVisible();
  await expect(page.getByText("Entre na sua conta para abrir o painel.")).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
  expect(errors).toEqual([]);
});
