import type { ExhaustiveDataCollection } from "@sentry/react";
import { APP_VERSION } from "./appVersion";
import { scrubDeep } from "./scrubReport";

/**
 * Nada que identifique o jogador. A partir da versão 11 o SDK coleta tudo por padrão (inclusive o IP),
 * então cada categoria fica desligada aqui; uma categoria nova quebra a compilação até ser decidida.
 */
const COLLECT_NOTHING_PERSONAL = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  // Linhas do código em volta do erro: não são dados do jogador
  frameContextLines: 5,
} satisfies ExhaustiveDataCollection;

/**
 * Relatório de erros (Sentry). Só liga quando o build tem VITE_SENTRY_DSN:
 * sem ele, nada é carregado nem enviado. O SDK vem em um pedaço separado do bundle.
 */
export function startErrorReporting(native: boolean): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn || import.meta.env.DEV) return;
  void import("@sentry/react")
    .then((Sentry) => {
      Sentry.init({
        dsn,
        release: `cunoku@${APP_VERSION}`,
        environment: native ? "app" : "web",
        // Só erros: sem rastreamento de navegação, replay ou dados pessoais
        dataCollection: COLLECT_NOTHING_PERSONAL,
        tracesSampleRate: 0,
        ignoreErrors: ["ResizeObserver loop", "Failed to fetch", "Load failed", "NetworkError"],
        // O código da sala e o id do jogador ficam nos endereços, inclusive no histórico de navegação
        beforeSend: (event) => scrubDeep(event),
      });
    })
    .catch(() => undefined);
}
