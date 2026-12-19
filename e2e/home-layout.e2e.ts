import { expect, test } from "./fixtures";

const TOOLBAR = [
  "Instalar app",
  "Histórico",
  "Amigos",
  "Ranking",
  "Seu perfil",
  "Ajustar volume",
  "Verso e tapete",
  "Desafios da semana",
  "Configurações",
];

/** Celulares em pé (360 a 430), os extremos em volta, tablet e celulares deitados. */
const SCREENS = [
  [320, 640], [360, 800], [375, 667], [390, 844], [393, 851], [412, 915], [430, 932],
  [441, 900], [520, 900], [639, 900], [640, 900], [768, 1024],
  [568, 320], [640, 360], [740, 360], [844, 390],
] as const;

test("menu inicial cabe na tela: nada espremido, sobreposto ou cortado", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Configurações", exact: true })).toBeVisible();
  // O Chrome do celular oferece a instalação: com o botão a barra fica no pior caso
  await page.evaluate(() => window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true })));
  await expect(page.getByRole("button", { name: "Instalar app", exact: true })).toBeVisible();

  const items = [page.getByRole("combobox"), ...TOOLBAR.map((name) => page.getByRole("button", { name, exact: true }))];
  for (const item of items) await expect(item).toBeVisible();

  for (const [width, height] of SCREENS) {
    await test.step(`${width}x${height}`, async () => {
      await page.setViewportSize({ width, height });
      const problems = async () => {
        const boxes = await Promise.all(items.map(async (item) => (await item.boundingBox())!));
        const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
        const create = (await page.getByRole("button", { name: "Criar Nova Partida" }).boundingBox())!;
        const found: string[] = [];
        boxes.forEach((a, i) => {
          const name = ["Idioma", ...TOOLBAR][i];
          if (a.x < 0 || a.x + a.width > width) found.push(`${name} sai da tela`);
          if (a.width < a.height - 1) found.push(`${name} espremido (${Math.round(a.width)}x${Math.round(a.height)})`);
          for (const [j, b] of [...boxes, title, create].entries()) {
            if (j <= i) continue;
            const overlap = a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
            if (overlap) found.push(`${name} em cima de ${["Idioma", ...TOOLBAR, "título", "Criar Nova Partida"][j]}`);
          }
        });
        return found;
      };
      // Espera o layout assentar depois de mudar o tamanho (e a animação de entrada do título)
      await expect.configure({ soft: true }).poll(problems, { timeout: 2500 }).toEqual([]);
      if (process.env.LAYOUT_SHOTS) await page.screenshot({ path: `${process.env.LAYOUT_SHOTS}/${width}x${height}.png`, animations: "disabled" });

      // O último botão do menu também precisa ser alcançável rolando a tela
      const rules = page.getByRole("button", { name: "Regras", exact: true });
      await rules.scrollIntoViewIfNeeded();
      await expect(rules).toBeInViewport({ ratio: 1 });
      await page.getByRole("heading", { level: 1 }).scrollIntoViewIfNeeded();
      await page.getByRole("button", { name: "Configurações", exact: true }).scrollIntoViewIfNeeded();
    });
  }
});
