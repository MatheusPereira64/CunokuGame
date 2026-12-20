import type { GameState } from "@shared/schema";
import { MAX_USAGE_EVENTS, RETURN_WINDOWS, type DeviceStep, type ReturnWindow, type UsageEvent } from "@shared/usageMetrics";
import { apiUrl } from "./gameServer";
import { isMetricReporter } from "./metrics";

/**
 * Medição anônima de uso. O que o aparelho já fez fica guardado só nele; para o servidor vão
 * passos soltos ("terminou a primeira partida"), que viram somas por dia. Ver shared/usageMetrics.ts.
 */
const STORAGE_KEY = "cunoku_usage";
const MATCH_PREFIX = "cunoku_usage_match_";
const MAX_QUEUE = 60;
const DAY_MS = 86_400_000;

type Queued = { event: UsageEvent; day: string };
type UsageRecord = {
  /** Dia da primeira vez; null em quem já jogava antes da medição existir (não entra nas contas de novatos) */
  first: string | null;
  last: string;
  done: DeviceStep[];
  finished: number;
  queue: Queued[];
};

/** Dia no fuso de quem joga: às 21h no Brasil já é amanhã em UTC. */
export function localDay(date: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** Quem pede para não ser medido (navegador) e robôs de busca ficam de fora. */
function measurable(): boolean {
  // Build de produção aberto em http://localhost fala com o servidor de verdade: os testes não podem entrar na conta
  if (import.meta.env.PROD && location.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return !nav.globalPrivacyControl && nav.doNotTrack !== "1" && !/\+https?:|lighthouse/i.test(nav.userAgent);
}

function load(): UsageRecord | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as UsageRecord | null;
    return saved && Array.isArray(saved.done) && Array.isArray(saved.queue) ? saved : null;
  } catch {
    return null;
  }
}

function save(record: UsageRecord): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
}

function alreadyPlayedBefore(): boolean {
  return Object.keys(localStorage).some((key) => key.startsWith("cunoku_") && key !== STORAGE_KEY);
}

function push(record: UsageRecord, event: UsageEvent, day: string): void {
  record.queue = [...record.queue, { event, day }].slice(-MAX_QUEUE);
}

/** Passo contado uma vez por aparelho, no dia da primeira vez dele. */
function step(record: UsageRecord, name: DeviceStep): void {
  if (!record.first || record.done.includes(name)) return;
  record.done.push(name);
  push(record, name, record.first);
}

function update(change: (record: UsageRecord) => void): void {
  try {
    const record = load();
    if (!record || !measurable()) return;
    change(record);
    save(record);
  } catch {
    return;
  }
  void flush();
}

/** Ao abrir o jogo ou voltar para ele. */
export function trackVisit(now: Date = new Date()): void {
  try {
    if (!measurable()) return;
    const today = localDay(now);
    const saved = load();
    if (!saved) save({ first: alreadyPlayedBefore() ? null : today, last: "", done: [], finished: 0, queue: [] });
    update((record) => {
      step(record, "new");
      if (record.last === today) return;
      record.last = today;
      push(record, "day", today);
      if (!record.first) return;
      const age = daysBetween(record.first, today);
      for (const [name, { from, to }] of Object.entries(RETURN_WINDOWS)) {
        if (age >= from && age <= to) step(record, name as ReturnWindow);
      }
    });
  } catch {
    // Sem armazenamento não há medição
  }
}

/** Acompanha a mesa: começo e fim, uma vez cada por partida (recarregar a página não repete). */
export function trackMatch(args: { state: GameState; playerId: string; matchId: string; isOffline: boolean; tutorial: boolean }): void {
  const { state, isOffline, tutorial } = args;
  if (state.turnPhase === "waiting") return;
  const ended = Boolean(state.winnerId);
  try {
    const key = MATCH_PREFIX + args.matchId;
    const known = sessionStorage.getItem(key);
    if (ended ? known !== "open" : known === "open") return;
    sessionStorage.setItem(key, ended ? "done" : "open");
  } catch {
    return;
  }
  // Partida retomada em outra aba: o começo já foi contado
  if (!ended && state.round > 1) return;
  update((record) => {
    if (tutorial) return step(record, ended ? "tutorial.done" : "tutorial.start");
    let mode: "bots" | "online" | "daily" = isOffline ? "bots" : "online";
    if (state.dailyDay) mode = "daily";
    if (isMetricReporter(state, args.playerId)) push(record, `${ended ? "end" : "start"}.${mode}`, localDay());
    if (!ended) return step(record, "match.start");
    record.finished += 1;
    step(record, "match.done");
    if (record.finished >= 2) step(record, "match.second");
    if (mode === "online") step(record, "online.done");
  });
}

let sending = false;

/** Tira da fila o próximo lote (ou devolve o que não chegou). */
function editQueue(change: (queue: Queued[]) => Queued[]): void {
  const record = load();
  if (record) save({ ...record, queue: change(record.queue).slice(-MAX_QUEUE) });
}

/**
 * Manda o que está guardado; sem internet, fica para a próxima vez.
 * O lote sai da fila antes do envio: se a página recarregar no meio, o pedido chega mesmo assim
 * (keepalive) e contaria em dobro se ainda estivesse guardado.
 */
async function flush(): Promise<void> {
  if (sending || !navigator.onLine) return;
  sending = true;
  let events: Queued[] = [];
  try {
    while ((events = load()?.queue.slice(0, MAX_USAGE_EVENTS) ?? []).length > 0) {
      const size = events.length;
      editQueue((queue) => queue.slice(size));
      const res = await fetch(apiUrl("/api/rank/metrics/usage"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ events }),
        keepalive: true,
      });
      // Recusado pelo formato não adianta repetir; fora do ar, sim
      if (!res.ok && res.status !== 400) throw new Error(`HTTP ${res.status}`);
    }
  } catch {
    const unsent = events;
    editQueue((queue) => [...unsent, ...queue]);
  } finally {
    sending = false;
  }
}
