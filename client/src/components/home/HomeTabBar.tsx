import { ArrowDown, House, Library, UserRound, Users, type LucideIcon } from "lucide-react";
import { useI18n } from "@/contexts/i18n-context";
import type { HomeTab } from "@/hooks/use-home-tab";
import { cn } from "@/lib/utils";

const TABS: { id: HomeTab; icon: LucideIcon }[] = [
  { id: "play", icon: House },
  { id: "social", icon: Users },
  { id: "collection", icon: Library },
  { id: "profile", icon: UserRound },
];

interface HomeTabBarProps {
  tab: HomeTab;
  onChange: (tab: HomeTab) => void;
  compact: boolean;
  /** Quem tentou jogar sem nome: aponta a aba Perfil */
  nameHint: boolean;
}

/** Abas fixas embaixo do menu inicial, como num app. */
export function HomeTabBar({ tab, onChange, compact, nameHint }: HomeTabBarProps) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t("home.tabs")}
      className={cn("pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center", !compact && "sm:bottom-3")}
    >
      <div
        className={cn(
          "pointer-events-auto flex w-full border-t border-indigo-100 bg-white/95 shadow-[0_-6px_20px_rgba(30,27,75,0.08)] backdrop-blur",
          fit(compact),
        )}
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {TABS.map(({ id, icon: Icon }) => {
          const active = id === tab;
          const hint = nameHint && id === "profile" && !active;
          return (
            <div key={id} className="relative flex flex-1">
              {hint && (
                <div className="pointer-events-none absolute bottom-full right-1 mb-2 flex w-36 flex-col items-end">
                  <span className="rounded-lg bg-amber-500 px-2 py-1 text-center text-xs font-semibold text-amber-950 shadow-md">
                    {t("queue.nameHint")}
                  </span>
                  <ArrowDown className="mr-[calc(50%-0.875rem)] mt-0.5 h-7 w-7 animate-bounce text-amber-500 drop-shadow" />
                </div>
              )}
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onChange(id)}
                className={cn(
                  "flex flex-1 items-center justify-center font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500",
                  compact ? "h-11 flex-row gap-1.5 text-xs" : "h-16 flex-col gap-0.5 text-[11px]",
                  active ? "text-indigo-900" : "text-stone-400 hover:text-indigo-700",
                  hint && "animate-pulse text-amber-600",
                )}
              >
                <span
                  className={cn(
                    "flex items-center justify-center rounded-full transition-colors",
                    compact ? "h-7 w-9" : "h-8 w-14",
                    active && "bg-indigo-100",
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                {t(`home.tab.${id}`)}
              </button>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

function fit(compact: boolean) {
  // Celular deitado: barra mais baixa; telas largas: cartão flutuante centralizado
  return compact ? "max-w-xl sm:rounded-t-2xl sm:border-x" : "max-w-md sm:rounded-2xl sm:border";
}
