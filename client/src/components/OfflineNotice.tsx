import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { useI18n } from "@/contexts/i18n-context";
import { cn } from "@/lib/utils";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

const isOnline = () => navigator.onLine;

export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline, () => true);
}

/** Sem internet o jogo contra bots continua funcionando: o aviso diz isso em vez de deixar o menu falhar. */
export function OfflineNotice({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const online = useIsOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 text-left text-amber-950 shadow-sm",
        compact ? "mt-2 p-2 text-[11px]" : "mx-auto mt-4 max-w-md p-3 text-sm",
      )}
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t("offline.notice")}</span>
    </div>
  );
}
