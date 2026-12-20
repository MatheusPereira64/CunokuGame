import { sql } from "drizzle-orm";
import { z } from "zod";
import { recordMetrics } from "./metrics";

/**
 * Quem volta e onde para, só com somas por dia em `metric_daily`.
 * O aparelho sabe em que dia abriu o jogo pela primeira vez e manda cada passo uma vez só;
 * o servidor soma no dia informado. Nenhum identificador sai do aparelho.
 */

/** Passos contados uma vez por aparelho, somados no dia em que ele abriu o jogo pela primeira vez. */
export const DEVICE_STEPS = [
  "new",
  "back.d1",
  "back.week",
  "back.month",
  "tutorial.start",
  "tutorial.done",
  "match.start",
  "match.done",
  "match.second",
  "online.done",
] as const;
export type DeviceStep = (typeof DEVICE_STEPS)[number];

/** Contagens do dia em que aconteceram: aparelhos que abriram o jogo, partidas começadas e terminadas. */
export const DAY_EVENTS = ["day", "start.bots", "start.online", "start.daily", "end.bots", "end.online", "end.daily"] as const;
export type UsageEvent = DeviceStep | (typeof DAY_EVENTS)[number];

/** Dias depois da primeira vez em que voltar conta para cada faixa. */
export const RETURN_WINDOWS = {
  "back.d1": { from: 1, to: 1 },
  "back.week": { from: 2, to: 7 },
  "back.month": { from: 8, to: 30 },
} as const;
export type ReturnWindow = keyof typeof RETURN_WINDOWS;

export const MAX_USAGE_EVENTS = 20;
/** Cabe a última faixa de volta e o que ficou guardado sem internet. */
const OLDEST_DAY = 45;
const DAY_MS = 86_400_000;

const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const daysBefore = (now: Date, days: number) => dayKey(new Date(now.getTime() - days * DAY_MS));

export const usageMetricSchema = z.object({
  events: z
    .array(z.object({ event: z.enum([...DEVICE_STEPS, ...DAY_EVENTS]), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
    .min(1)
    .max(MAX_USAGE_EVENTS),
});
export type UsageMetric = z.infer<typeof usageMetricSchema>;

type Db = { execute: (query: ReturnType<typeof sql>) => Promise<unknown> };

/** Soma os passos. Dia fora do alcance (relógio errado) é descartado; o fuso pode adiantar um dia. */
export async function recordUsage(db: Db, metric: UsageMetric, now: Date = new Date()): Promise<void> {
  const oldest = daysBefore(now, OLDEST_DAY);
  const newest = daysBefore(now, -1);
  for (const { event, day } of metric.events) {
    if (day >= oldest && day <= newest) await recordMetrics(db, day, [`usage.${event}`]);
  }
}

export type UsageSummary = {
  days: number;
  /** Soma, no período, dos aparelhos que abriram o jogo em cada dia */
  opens: number;
  /** Passos de quem abriu o jogo pela primeira vez no período */
  steps: Record<DeviceStep, number>;
  /** Só conta quem já teve tempo de voltar: `of` são os aparelhos novos, `count` os que voltaram */
  returns: Record<ReturnWindow, { of: number; count: number }>;
  matches: Record<"bots" | "online" | "daily", { started: number; finished: number }>;
};

type DayCount = { day: string; key: string; count: number };

const RETURN_DAYS = 90;

export function summarizeUsage(rows: DayCount[], days: number, now: Date): UsageSummary {
  const sum = (event: UsageEvent, from: string, to = "9999") =>
    rows.reduce((n, r) => (r.key === `usage.${event}` && r.day >= from && r.day <= to ? n + r.count : n), 0);
  const since = daysBefore(now, days - 1);
  const returns = Object.fromEntries(
    Object.entries(RETURN_WINDOWS).map(([window, { to }]) => {
      // O dia seguinte só fecha à meia-noite: quem ainda pode voltar hoje fica de fora
      const range = [daysBefore(now, RETURN_DAYS - 1), daysBefore(now, to + 1)] as const;
      return [window, { of: sum("new", ...range), count: sum(window as ReturnWindow, ...range) }];
    }),
  ) as UsageSummary["returns"];
  const match = (mode: "bots" | "online" | "daily") => ({ started: sum(`start.${mode}`, since), finished: sum(`end.${mode}`, since) });
  return {
    days,
    opens: sum("day", since),
    steps: Object.fromEntries(DEVICE_STEPS.map((step) => [step, sum(step, since)])) as UsageSummary["steps"],
    returns,
    matches: { bots: match("bots"), online: match("online"), daily: match("daily") },
  };
}

export async function usageSummary(db: Db, days = 30, now: Date = new Date()): Promise<UsageSummary> {
  const result = await db.execute(
    sql`SELECT day, key, count FROM metric_daily WHERE key LIKE 'usage.%' AND day >= ${daysBefore(now, RETURN_DAYS - 1)}`,
  );
  const rows = (Array.isArray(result) ? result : ((result as { rows?: unknown[] })?.rows ?? [])) as Record<string, unknown>[];
  return summarizeUsage(rows.map((r) => ({ day: String(r.day), key: String(r.key), count: Number(r.count) || 0 })), days, now);
}
