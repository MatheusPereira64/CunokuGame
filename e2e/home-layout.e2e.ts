import { expect, test } from "./fixtures";

const TABS = ["Jogar", "Social", "Coleção", "Perfil"];

/** Celulares em pé (360 a 430), os extremos em volta, tablet, computador e celulares deitados. */
const SCREENS = [
  [320, 640], [360, 800], [375, 667], [390, 844], [393, 851], [412, 915], [430, 932],
  [520, 900], [640, 900], [768, 1024], [1280, 800],
  [568, 320], [640, 360], [740, 360], [844, 390],
] as const;

// No Natal o menu ganha uma faixa a mais: confere as duas épocas, sem depender do dia em que o teste roda
for (const [season, day] of [["dia comum", "2026-06-10"], ["Natal", "2026-12-24"]] as const) {
test(`menu inicial cabe na tela (${season}): nada espremido, sobreposto ou cortado`, async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
  await page.goto("/");
  await expect(page.getByText("Mesa de Natal", { exact: true })).toBeVisible({ visible: season === "Natal" });
  const top = [page.getByRole("combobox"), page.getByRole("button", { name: "Configurações", exact: true })];
  const tabs = TABS.map((name) => page.getByRole("navigation").getByRole("button", { name, exact: true }));
  for (const item of [...top, ...tabs]) await expect(item).toBeVisible();

  for (const [width, height] of SCREENS) {
    await test.step(`${width}x${height}`, async () => {
      await page.setViewportSize({ width, height });
      const problems = async () => {
        const boxes = await Promise.all([...top, ...tabs].map(async (item) => (await item.boundingBox())!));
        const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
        const create = (await page.getByRole("button", { name: "Criar Nova Partida" }).boundingBox())!;
        const names = ["Idioma", "Configurações", ...TABS, "título", "Criar Nova Partida"];
        const all = [...boxes, title, create];
        const found: string[] = [];
        boxes.forEach((a, i) => {
          if (a.x < 0 || a.x + a.width > width || a.y + a.height > height) found.push(`${names[i]} sai da tela`);
          if (a.width < a.height - 1) found.push(`${names[i]} espremido (${Math.round(a.width)}x${Math.round(a.height)})`);
          for (const [j, b] of all.entries()) {
            if (j <= i) continue;
            const overlap = a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
            if (overlap) found.push(`${names[i]} em cima de ${names[j]}`);
          }
        });
        return found;
      };
      // Espera o layout assentar depois de mudar o tamanho (e a animação de entrada do título)
      await expect.configure({ soft: true }).poll(problems, { timeout: 2500 }).toEqual([]);
      if (process.env.LAYOUT_SHOTS) await page.screenshot({ path: `${process.env.LAYOUT_SHOTS}/${day}-${width}x${height}.png`, animations: "disabled" });

      // Rolando até o fim, o último botão do menu fica inteiro acima da barra de abas
      const rules = page.getByRole("button", { name: "Regras", exact: true });
      await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        for (const el of document.querySelectorAll<HTMLElement>("body *")) {
          if (el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === "auto") el.scrollTop = el.scrollHeight;
        }
      });
      await expect(rules).toBeInViewport({ ratio: 1 });
      const bar = (await page.getByRole("navigation").getByRole("button", { name: "Jogar", exact: true }).boundingBox())!;
      const box = (await rules.boundingBox())!;
      expect.soft(box.y + box.height, "Regras embaixo da barra de abas").toBeLessThanOrEqual(bar.y + 1);
      await page.getByRole("heading", { level: 1 }).scrollIntoViewIfNeeded();
    });
  }
});
}
