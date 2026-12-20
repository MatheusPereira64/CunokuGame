import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { METRICS_TABLE_SQL, metricsSummary, recordMetrics } from "./metrics";
import { MAX_USAGE_EVENTS, recordUsage, usageMetricSchema, usageSummary, type UsageEvent } from "./usageMetrics";

const NOW = new Date("2026-12-20T12:00:00Z");

async function freshDb() {
  const db = drizzle(new PGlite());
  await db.execute(METRICS_TABLE_SQL);
  return db;
}

describe("medição anônima de uso", () => {
  it("calcula volta e passos pelo dia em que o aparelho chegou", async () => {
    const db = await freshDb();
    const add = (day: string, ...events: UsageEvent[]) => recordUsage(db, { events: events.map((event) => ({ event, day })) }, NOW);
    await add("2026-12-10", "new", "new", "new", "new", "back.d1", "back.week", "back.week", "match.start", "match.start", "match.done");
    // Chegou ontem: ainda dá tempo de voltar, então não entra na conta de quem volta
    await add("2026-12-19", "new", "match.start");
    await add("2026-12-20", "day", "day", "start.bots", "start.bots", "end.bots");

    const usage = await usageSummary(db, 30, NOW);
    expect(usage.returns["back.d1"]).toEqual({ of: 4, count: 1 });
    expect(usage.returns["back.week"]).toEqual({ of: 4, count: 2 });
    expect(usage.returns["back.month"]).toEqual({ of: 0, count: 0 });
    expect(usage.steps).toMatchObject({ new: 5, "match.start": 3, "match.done": 1, "match.second": 0 });
    expect(usage.matches.bots).toEqual({ started: 2, finished: 1 });
    expect(usage.opens).toBe(2);
  });

  it("descarta dia impossível e não mostra uso na página pública", async () => {
    const db = await freshDb();
    await recordUsage(db, { events: [{ event: "new", day: "2020-01-01" }, { event: "new", day: "2027-01-01" }, { event: "new", day: "2026-12-21" }] }, NOW);
    await recordMetrics(db, "2026-12-20", ["games"]);
    expect((await usageSummary(db, 30, NOW)).steps.new).toBe(1);
    expect((await metricsSummary(db, 30, NOW)).totals).toEqual({ games: 1 });
  });

  it("recusa passo desconhecido, texto livre e lote grande demais", () => {
    const ok = { event: "new", day: "2026-12-20" };
    expect(usageMetricSchema.safeParse({ events: [ok] }).success).toBe(true);
    expect(usageMetricSchema.safeParse({ events: [{ ...ok, event: "ana@teste.dev" }] }).success).toBe(false);
    expect(usageMetricSchema.safeParse({ events: [{ ...ok, day: "ontem" }] }).success).toBe(false);
    expect(usageMetricSchema.safeParse({ events: Array(MAX_USAGE_EVENTS + 1).fill(ok) }).success).toBe(false);
  });
});
