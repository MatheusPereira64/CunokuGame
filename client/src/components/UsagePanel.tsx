import type { UsageSummary } from "@shared/usageMetrics";
import { useI18n } from "@/contexts/i18n-context";

type Row = { label: string; count: number; of: number };

/** Painel do administrador: quem volta, até onde chegam os novatos e quantas partidas terminam. */
export function UsagePanel({ usage }: { usage: UsageSummary }) {
  const { t } = useI18n();
  const { steps, returns, matches } = usage;
  const fresh = steps["new"];
  const step = (name: "tutorial.start" | "tutorial.done" | "match.start" | "match.done" | "match.second" | "online.done"): Row => ({
    label: t(`usage.${name}`),
    count: steps[name],
    of: fresh,
  });
  return (
    <div className="space-y-5 border-t border-gray-200 pt-4">
      <div>
        <h2 className="text-base font-bold text-indigo-900">{t("usage.title", { days: String(usage.days) })}</h2>
        <p className="text-xs text-gray-600">{t("usage.note")}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Tile label={t("usage.new")} value={String(fresh)} />
        <Tile label={t("usage.opensPerDay")} value={(usage.opens / usage.days).toFixed(1)} />
      </div>
      <Shares
        title={t("usage.returns")}
        rows={(["back.d1", "back.week", "back.month"] as const).map((w) => ({ label: t(`usage.${w}`), ...returns[w] }))}
      />
      <Shares
        title={t("usage.steps")}
        rows={[step("tutorial.start"), step("tutorial.done"), step("match.start"), step("match.done"), step("match.second"), step("online.done")]}
      />
      <Shares
        title={t("usage.matches")}
        rows={(["bots", "online", "daily"] as const).map((m) => ({ label: t(`stats.mode.${m}`), count: matches[m].finished, of: matches[m].started }))}
      />
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-gray-50 p-3 text-center">
      <div className="text-xs text-gray-600">{label}</div>
      <div className="font-mono text-2xl font-bold text-indigo-900">{value}</div>
    </div>
  );
}

function Shares({ title, rows }: { title: string; rows: Row[] }) {
  const { t } = useI18n();
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold text-indigo-900">{title}</h3>
      <ul className="space-y-2">
        {rows.map((r) => {
          // Partida começada ontem e terminada hoje pode passar de 100% num período curto
          const pct = r.of > 0 ? Math.min(100, Math.round((r.count / r.of) * 100)) : 0;
          return (
            <li key={r.label} className="text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-gray-700">{r.label}</span>
                <span className="shrink-0 font-mono text-gray-700">
                  {r.of > 0 ? t("usage.share", { pct: String(pct), count: String(r.count), of: String(r.of) }) : t("usage.noData")}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
