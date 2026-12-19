import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { Download } from "lucide-react";
import { useI18n } from "@/contexts/i18n-context";
import { cn } from "@/lib/utils";
import { isNativeApp } from "@/lib/gameServer";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Instalação do Cunoku na tela inicial do celular (PWA).
 * Android/Chrome: só existe quando o navegador oferece instalação.
 * iOS: o Safari não avisa, então fica sempre disponível com a dica de como instalar.
 */
export function useInstallPrompt() {
  const { t } = useI18n();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || isNativeApp()) {
      setInstalled(true);
      return;
    }

    const isIos =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIos) {
      setIosHint(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (deferred) {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
      }
      setDeferred(null);
      return;
    }
    if (iosHint) alert(t("install.iosHint"));
  };

  return { available: !installed && (deferred !== null || iosHint), install };
}

/** Botão para instalar o Cunoku na tela inicial do celular (PWA). */
export function InstallAppButton({ className, compact }: { className?: string; compact?: boolean }) {
  const { t } = useI18n();
  const { available, install } = useInstallPrompt();
  if (!available) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size={compact ? "sm" : "md"}
      className={cn(
        "shrink-0 whitespace-nowrap border-indigo-300 text-indigo-900 bg-white/90 hover:bg-white shadow-md",
        compact ? "h-8 text-xs px-2 max-lg:w-8 max-lg:px-0" : "h-10 px-3 text-sm max-lg:w-10 max-lg:px-0",
        className
      )}
      onClick={() => void install()}
      aria-label={t("install.addToHome")}
    >
      <Download className={cn(compact ? "w-3.5 h-3.5 mr-1" : "w-4 h-4 mr-2", "max-lg:mr-0")} />
      <span className="max-lg:hidden">{t("install.addToHome")}</span>
    </Button>
  );
}
