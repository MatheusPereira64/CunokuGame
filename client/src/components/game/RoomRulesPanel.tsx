import { useState } from "react";
import { ChevronDown, Settings2 } from "lucide-react";
import {
  FINAL_ROUNDS_OPTIONS,
  isDefaultRules,
  POWER_GROUP_IDS,
  TOURNAMENT_OPTIONS,
  TURN_SECONDS_OPTIONS,
  type PowerGroup,
  type RoomRules,
} from "@shared/roomRules";
import { useI18n } from "@/contexts/i18n-context";
import { cn } from "@/lib/utils";

type Tone = "dark" | "light";

const TONES: Record<Tone, { box: string; label: string; chip: string; chipOn: string; muted: string }> = {
  dark: {
    box: "border-white/15 bg-black/30 text-white",
    label: "text-white/60",
    chip: "border-white/20 bg-white/5 text-white/80 hover:bg-white/10",
    chipOn: "border-amber-300 bg-amber-300 text-amber-950",
    muted: "text-white/60",
  },
  light: {
    box: "border-indigo-100 bg-indigo-50/60 text-indigo-950",
    label: "text-indigo-900/70",
    chip: "border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-50",
    chipOn: "border-indigo-700 bg-indigo-700 text-white",
    muted: "text-indigo-900/70",
  },
};

function Chips<T extends number | string>({
  tone,
  value,
  options,
  label,
  onChange,
}: {
  tone: Tone;
  value: T;
  options: readonly T[];
  label: (v: T) => string;
  onChange: (v: T) => void;
}) {
  const c = TONES[tone];
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={String(o)}
          type="button"
          aria-pressed={o === value}
          onClick={() => onChange(o)}
          className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors", o === value ? c.chipOn : c.chip)}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}

/** Resumo das regras em uma linha ("45 s por jogada · 2 rodadas finais · …"). */
export function rulesSummary(rules: RoomRules, t: (k: string, v?: Record<string, string>) => string, withTurnTime: boolean): string {
  const parts: string[] = [];
  if (withTurnTime) parts.push(t("roomRules.sumTurn", { seconds: String(rules.turnSeconds) }));
  parts.push(t("roomRules.sumFinal", { count: String(rules.finalRounds) }));
  parts.push(rules.powersOff.length === 0 ? t("roomRules.sumAllPowers") : t("roomRules.sumPowersOff", { count: String(rules.powersOff.length) }));
  parts.push(rules.tournamentTarget > 0 ? t("roomRules.sumTournament", { points: String(rules.tournamentTarget) }) : t("roomRules.sumSingle"));
  if (rules.teams) parts.push(t("roomRules.sumTeams"));
  return parts.join(" · ");
}

/**
 * Regras da partida. Quem pode editar (host, ou quem cria contra bots) abre o painel;
 * os outros veem só o resumo.
 */
export function RoomRulesPanel({
  rules,
  onChange,
  tone = "dark",
  withTurnTime = true,
  compact = false,
}: {
  rules: RoomRules;
  /** Ausente: só leitura */
  onChange?: (rules: RoomRules) => void;
  tone?: Tone;
  withTurnTime?: boolean;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const c = TONES[tone];
  const editable = !!onChange;
  const set = (patch: Partial<RoomRules>) => onChange?.({ ...rules, ...patch });
  const togglePower = (id: PowerGroup) =>
    set({ powersOff: rules.powersOff.includes(id) ? rules.powersOff.filter((p) => p !== id) : [...rules.powersOff, id] });

  return (
    <div className={cn("rounded-xl border text-left", c.box, compact ? "p-2" : "p-3")}>
      <button
        type="button"
        className="flex w-full items-center gap-2 text-left disabled:cursor-default"
        onClick={() => setOpen((o) => !o)}
        disabled={!editable}
        aria-expanded={editable ? open : undefined}
      >
        <Settings2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold uppercase tracking-wide">
            {t(isDefaultRules(rules) ? "roomRules.titleDefault" : "roomRules.title")}
          </span>
          <span className={cn("block text-[11px] leading-snug", c.muted)}>{rulesSummary(rules, t, withTurnTime)}</span>
        </span>
        {editable && <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden="true" />}
      </button>

      {editable && open && (
        <div className="mt-3 space-y-3">
          {withTurnTime && (
            <div>
              <div className={cn("mb-1 text-[11px] font-semibold", c.label)}>{t("roomRules.turnTime")}</div>
              <Chips tone={tone} value={rules.turnSeconds} options={TURN_SECONDS_OPTIONS} label={(s) => `${s}s`} onChange={(turnSeconds) => set({ turnSeconds })} />
            </div>
          )}
          <div>
            <div className={cn("mb-1 text-[11px] font-semibold", c.label)}>{t("roomRules.finalRounds")}</div>
            <Chips tone={tone} value={rules.finalRounds} options={FINAL_ROUNDS_OPTIONS} label={(n) => String(n)} onChange={(finalRounds) => set({ finalRounds })} />
          </div>
          <div>
            <div className={cn("mb-1 text-[11px] font-semibold", c.label)}>{t("roomRules.tournament")}</div>
            <Chips
              tone={tone}
              value={rules.tournamentTarget}
              options={TOURNAMENT_OPTIONS}
              label={(n) => (n === 0 ? t("roomRules.single") : t("roomRules.upTo", { points: String(n) }))}
              onChange={(tournamentTarget) => set({ tournamentTarget })}
            />
            {rules.tournamentTarget > 0 && <p className={cn("mt-1 text-[11px]", c.muted)}>{t("roomRules.tournamentHint", { points: String(rules.tournamentTarget) })}</p>}
          </div>
          <div>
            <div className={cn("mb-1 text-[11px] font-semibold", c.label)}>{t("roomRules.teams")}</div>
            <Chips
              tone={tone}
              value={rules.teams ? "on" : "off"}
              options={["off", "on"] as const}
              label={(v) => t(v === "on" ? "roomRules.teamsOn" : "roomRules.teamsOff")}
              onChange={(v) => set({ teams: v === "on" })}
            />
            {rules.teams && <p className={cn("mt-1 text-[11px]", c.muted)}>{t("roomRules.teamsHint")}</p>}
          </div>
          <div>
            <div className={cn("mb-1 text-[11px] font-semibold", c.label)}>{t("roomRules.powers")}</div>
            <div className="flex flex-wrap gap-1.5">
              {POWER_GROUP_IDS.map((id) => {
                const on = !rules.powersOff.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => togglePower(id)}
                    className={cn("rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors", on ? c.chipOn : cn(c.chip, "line-through opacity-70"))}
                  >
                    {t(`roomRules.power.${id}`)}
                  </button>
                );
              })}
            </div>
            <p className={cn("mt-1 text-[11px]", c.muted)}>{t("roomRules.powersHint")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
