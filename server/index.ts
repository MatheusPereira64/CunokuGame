import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "node:http";

const app = express();
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      // Não logar body (pode conter token/PIN)
      log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
    }
  });

  next();
});

/** Apaga as mesas online e as denúncias antigas ao subir e uma vez por dia. No Cloudflare quem faz isso é o cron do Worker. */
function scheduleRoomCleanup(db: unknown) {
  const run = async () => {
    try {
      const { purgeOldRooms } = await import("@shared/roomRetention");
      const removed = await purgeOldRooms(db);
      const { purgeOldReports } = await import("@shared/moderationService");
      await purgeOldReports(db as never);
      if (removed > 0) log(`Old rooms removed: ${removed}`);
    } catch (err: any) {
      log(`Warning: Could not remove old rooms: ${err.message}`);
    }
  };
  void run();
  setInterval(run, 24 * 60 * 60 * 1000).unref();
}

async function ensureRoomsTable(db: { execute: (query: unknown) => Promise<unknown> }) {
  const { sql } = await import("drizzle-orm");
  const { CREATE_ROOMS_TABLE } = await import("@shared/schemaSql");
  try {
    await db.execute(sql`SELECT 1 FROM rooms LIMIT 1`);
    log("Database tables verified");
    return;
  } catch {
    log("Creating database tables...");
  }

  try {
    await db.execute(sql`DROP TABLE IF EXISTS rooms CASCADE;`);
  } catch (dropErr: any) {
    log(`Warning: Could not drop existing table: ${dropErr.message}`, "db-init");
  }

  await db.execute(CREATE_ROOMS_TABLE);
  log("Database tables created successfully");

  try {
    await db.execute(sql`SELECT 1 FROM rooms LIMIT 1`);
    log("Database table verified after creation");
  } catch (verifyErr: any) {
    log(`Error: Table verification failed after creation: ${verifyErr.message}`, "db-init");
    throw verifyErr;
  }
}

void (async () => {
  // Initialize database tables if in production and DATABASE_URL is set
  if (process.env.NODE_ENV === "production" && process.env.DATABASE_URL) {
    try {
      const { getDb } = await import("./db");
      const db = await getDb();
      if (db) {
        await ensureRoomsTable(db);
        scheduleRoomCleanup(db);
      }
    } catch (err: any) {
      log(`Warning: Could not initialize database: ${err.message}`, "db-init");
      // Continue anyway - will use MemoryStorage if database fails
    }
  }
  
  await registerRoutes(httpServer, app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // Uma porta só serve a API, o WebSocket e o site (PORT; 5000 se não vier)
  const port = Number.parseInt(process.env.PORT || "5000", 10);
  // Aceita conexões na LAN (necessário para partida Wi‑Fi local). Override: HOST=127.0.0.1
  const host = process.env.HOST || "0.0.0.0";
  httpServer.listen(
    port,
    host,
    () => {
      log(`serving on ${host}:${port}`);
      void import("./lanInfo").then(({ buildLanInfo }) => {
        const lan = buildLanInfo(port);
        if (lan.joinBaseUrls.length > 0) {
          log(`LAN URLs: ${lan.joinBaseUrls.join(", ")}`);
        }
      }).catch(() => {
        // ignore
      });
    },
  );
})();
