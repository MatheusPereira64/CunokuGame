import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    // Cada banco temporário (PGlite) leva uns 3 s para abrir nas máquinas do GitHub; o padrão de 5 s estourava
    testTimeout: 20_000,
    include: ["**/*.{test,spec}.{ts,tsx}"],
    exclude: ["node_modules", "dist", "client/dist"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: [
        "server/game.ts",
        "client/src/components/game/helpers.ts",
        "client/src/components/game/seatPositions.ts",
        "shared/routes.ts",
        "client/src/components/animations/types.ts",
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
    },
  },
});
