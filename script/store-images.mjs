/**
 * Imagens das lojas, tiradas do jogo de verdade.
 * Uso: node script/store-images.mjs http://localhost:5002   (com o jogo já rodando)
 */
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const BASE = process.argv[2] ?? "http://localhost:5002";
const OUT = "docs/lojas/imagens";

/** width × height × scale = tamanho pedido pela loja. O jogo é jogado deitado no celular. */
const DEVICES = [
  { dir: "android", width: 640, height: 360, scale: 3 },
  { dir: "iphone", width: 956, height: 440, scale: 3 },
  { dir: "ipad", width: 1376, height: 1032, scale: 2 },
];

async function closeTips(page) {
  for (const name of ["Agora não", "Pular", "Não mostrar dicas", "Entendi"]) {
    const button = page.getByRole("button", { name, exact: true });
    if (await button.isVisible().catch(() => false)) await button.click({ timeout: 1500 }).catch(() => undefined);
  }
}

async function shoot(browser, { dir, width, height, scale }) {
  mkdirSync(`${OUT}/${dir}`, { recursive: true });
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: true,
    locale: "pt-BR",
  });
  await context.addInitScript(() => localStorage.setItem("cunoku_app_invite_dismissed_at", String(Date.now())));
  const page = await context.newPage();
  const save = async (name) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${dir}/${name}.jpg`, type: "jpeg", quality: 90 });
  };

  await page.goto(BASE);
  await closeTips(page);
  await save("1-menu");

  await page.getByRole("button", { name: "Jogar Contra Bots" }).click();
  await page.getByLabel("Seu nome (opcional)").fill("Yuki");
  await page.getByRole("button", { name: "Iniciar Partida" }).click();
  const deck = page.getByRole("button", { name: /baralho/i });
  const discard = page.getByRole("button", { name: "Descartar", exact: true });
  const cunoku = page.getByRole("button", { name: "CUNOKU", exact: true });
  const banner = page.getByText("CUNOKU!", { exact: true }).first();
  const over = page.locator("[role=dialog] h2", { hasText: "Fim de Jogo" });
  const taken = new Set();
  const once = async (name) => {
    if (taken.has(name)) return;
    taken.add(name);
    await save(name);
  };
  const deadline = Date.now() + 240_000;
  let turns = 0;
  while (Date.now() < deadline && !(await over.isVisible())) {
    await closeTips(page);
    if (await banner.isVisible().catch(() => false)) {
      await once("4-cunoku");
    } else if (await cunoku.isVisible().catch(() => false)) {
      await cunoku.click({ timeout: 1500 }).catch(() => undefined);
      await banner.waitFor({ timeout: 3000 }).then(() => once("4-cunoku"), () => undefined);
    } else if (await discard.isVisible().catch(() => false)) {
      if (turns >= 1) await once("3-escolha");
      await discard.click({ timeout: 1500 }).catch(() => undefined);
      turns++;
    } else if (await deck.isEnabled({ timeout: 1000 }).catch(() => false)) {
      if (turns >= 1) await once("2-mesa");
      await deck.click({ timeout: 1500 }).catch(() => undefined);
    }
    await page.waitForTimeout(250);
  }
  if (await over.isVisible()) {
    // As cartas são reveladas aos poucos: mostra tudo antes da foto
    await page.getByText("Mostrar tudo", { exact: true }).click({ timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(3000);
    await save("5-resultado");
  }
  await page.goto(`${BASE}/?tab=collection`);
  await closeTips(page);
  await page.getByRole("button", { name: /Álbum de bots/ }).click();
  await save("6-album");
  await context.close();
  console.log(`${dir}: ${width * scale}x${height * scale}`);
}

async function featureGraphic(browser) {
  const icon = readFileSync("client/public/icons/icon-512.png").toString("base64");
  const context = await browser.newContext({ viewport: { width: 1024, height: 500 } });
  const page = await context.newPage();
  await page.setContent(`
    <body style="margin:0;width:1024px;height:500px;display:flex;align-items:center;justify-content:center;gap:56px;
      background:radial-gradient(circle at 50% 45%,#1f6b4a,#0b2e20 78%);font-family:Georgia,serif;color:#fdf3d7">
      <img src="data:image/png;base64,${icon}" style="width:270px;height:270px;border-radius:56px;box-shadow:0 18px 50px rgba(0,0,0,.55)">
      <div>
        <div style="font-size:112px;font-weight:700;letter-spacing:2px;line-height:1">Cunoku</div>
        <div style="margin-top:22px;font-size:33px;color:#f0d38a">Blefe, memória e poderes</div>
      </div>
    </body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/destaque-1024x500.png` });
  await context.close();
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  // Um aparelho não depende do outro: tudo ao mesmo tempo
  await Promise.all([featureGraphic(browser), ...DEVICES.map((device) => shoot(browser, device))]);
} finally {
  await browser.close();
}
