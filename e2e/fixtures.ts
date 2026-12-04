import { test as base } from "@playwright/test";

/**
 * O convite "Jogue no app" busca a versão no GitHub e aparece alguns segundos depois de abrir.
 * Nos testes ele chegava a cobrir os botões no meio do caminho: já começa adiado.
 */
export const QUIET_APP_SCRIPT = () => {
  try {
    localStorage.setItem("cunoku_app_invite_dismissed_at", String(Date.now()));
  } catch {
    /* sem armazenamento */
  }
};

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(QUIET_APP_SCRIPT);
    await use(context);
  },
});

export { expect } from "@playwright/test";
