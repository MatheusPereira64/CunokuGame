import { defineConfig, devices } from "@playwright/test";

// Faz context.route valer também para o que o service worker busca: sem isso o teste
// sem internet passaria mesmo com o site quebrado, porque o SW continuaria indo à rede
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = "1";

const PORT = 5010;
const PROD_PORT = 5011;
/** Build de produção (com service worker), para o teste sem internet. Precisa de `npm run build` antes. */
export const PROD_URL = `http://localhost:${PROD_PORT}`;

/** Testes de ponta a ponta: sobem o servidor de desenvolvimento e jogam no navegador. */
export default defineConfig({
  testDir: "e2e",
  // .e2e.ts para o vitest (que pega *.test/*.spec) não tentar rodar estes testes
  testMatch: "**/*.e2e.ts",
  timeout: 5 * 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Gravar o registro em toda ação travava às vezes no fim de partida (página cheia de animações):
    // só grava na repetição de um teste que falhou
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } }],
  webServer: [
    {
      command: `npx cross-env NODE_ENV=development PORT=${PORT} tsx server/index.ts`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Só o site estático do build: o teste sem internet não usa a API
      command: `npx vite preview --port ${PROD_PORT} --strictPort`,
      url: PROD_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
