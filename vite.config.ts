import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { VitePWA } from "vite-plugin-pwa";
import { sentryVitePlugin } from "@sentry/bundler-plugins/vite";

/**
 * Mapas do código para o Sentry mostrar o arquivo e a linha de verdade em vez do código minificado.
 * Só com SENTRY_AUTH_TOKEN (nos workflows): o plugin gera os mapas, envia e não os deixa no build,
 * senão o código-fonte ficaria público no site e nos aplicativos.
 */
function sentrySourceMaps() {
  const authToken = process.env.SENTRY_AUTH_TOKEN;
  if (!authToken) return [];
  return sentryVitePlugin({
    org: "mp-software-and-technology",
    project: "cunoku-frontend",
    authToken,
    telemetry: false,
    sourcemaps: { delete: true },
    // A versão já vai em cada erro (errorReporting.ts); os mapas são achados pelo id de cada arquivo
    release: { create: false, finalize: false, inject: false },
    // Sentry fora do ar ou token vencido não pode impedir um deploy: só avisa no GitHub
    errorHandler: (err) => console.warn(`::warning::Mapas do código não enviados ao Sentry: ${err.message}`),
  });
}

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "favicon.png",
        "icons/CunokuGame.png",
        "icons/icon-192.png",
        "icons/icon-512.png",
        "icons/apple-touch-icon.png",
      ],
      manifest: {
        id: "/",
        name: "Cunoku",
        short_name: "Cunoku",
        description: "Jogo de cartas de mesa com tema japonês",
        lang: "pt-BR",
        theme_color: "#1c1917",
        background_color: "#1c1917",
        display: "standalone",
        display_override: ["standalone", "fullscreen", "minimal-ui"],
        orientation: "any",
        start_url: "/",
        scope: "/",
        categories: ["games", "entertainment"],
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
        ],
      },
      workbox: {
        // O mapa do service worker não passa pelo plugin do Sentry e ficaria público
        sourcemap: false,
        // Precache do build; ícones públicos entram via includeAssets
        // A página (html) fica fora do precache: guardada, ela abriria a versão antiga até o SW se atualizar
        globPatterns: ["**/*.{js,css,svg,woff2,png}"],
        navigateFallback: null,
        // Avisos com o app fechado: recebe o push e abre a sala ao tocar (client/public/push-sw.js)
        importScripts: ["/push-sw.js"],
        // WebSocket e API nunca passam pelo service worker
        navigateFallbackDenylist: [/^\/ws/, /^\/api/],
        runtimeCaching: [
          {
            // Navegação: rede primeiro (sempre a última versão); sem internet, a última página guardada
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkFirst",
            options: {
              cacheName: "cunoku-pages",
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 5 },
              plugins: [
                {
                  // Toda rota serve a mesma página (SPA): guardada numa chave só, qualquer endereço
                  // abre sem internet, inclusive /game/offline?player=..., que muda a cada partida
                  cacheKeyWillBeUsed: async ({ request }) => new URL("/", request.url).href,
                },
              ],
            },
          },
          {
            // Músicas e SFX: cache sob demanda (arquivos grandes)
            urlPattern: /\/audio\/.*\.mp3$/,
            handler: "CacheFirst",
            options: {
              cacheName: "cunoku-audio",
              expiration: { maxEntries: 20 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "google-fonts-stylesheets" },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-webfonts",
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      devOptions: {
        // Em localhost facilita testar “Adicionar à tela inicial”
        enabled: true,
        type: "module",
        // evitas warnings de glob vazio em client/dev-dist no npm run dev
        suppressWarnings: true,
      },
    }),
    // Por último: precisa ver os arquivos já prontos
    sentrySourceMaps(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
});

