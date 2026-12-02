import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/Button";
import { useI18n } from "@/contexts/i18n-context";
import { useToast } from "@/hooks/use-toast";
import { disablePush, enablePush, isPushEnabled, listenNativePushTaps, pushSupport, refreshPushSubscription } from "@/lib/pushNotifications";
import { isRankLoggedIn } from "@/lib/rankAuth";

/** iPhone no Safari: Web Push só existe com o site adicionado à Tela de Início. */
function iosNeedsHomeScreen(): boolean {
  if (typeof navigator === "undefined") return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches;
  return ios && !standalone;
}

/** Ligar/desligar os avisos com o app fechado (sua vez e convites de amigos). */
export function PushToggle() {
  const { t, language } = useI18n();
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(isPushEnabled);
  const [busy, setBusy] = useState(false);
  const support = pushSupport();

  if (support === "unsupported") {
    return iosNeedsHomeScreen() ? <p className="rounded-lg bg-indigo-50 p-2 text-xs text-indigo-900">{t("push.iosHint")}</p> : null;
  }

  const toggle = async () => {
    setBusy(true);
    try {
      if (enabled) {
        await disablePush();
        setEnabled(false);
        return;
      }
      const result = await enablePush(language);
      if (result === "enabled") {
        setEnabled(true);
        toast({ title: t("push.enabled") });
      } else {
        toast({ title: t(result === "denied" ? "push.denied" : "push.unavailable"), variant: "destructive" });
      }
    } catch {
      toast({ title: t("error.generic"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 p-2">
      {enabled ? <Bell className="h-4 w-4 shrink-0 text-indigo-700" /> : <BellOff className="h-4 w-4 shrink-0 text-gray-400" />}
      <p className="min-w-0 flex-1 text-xs text-indigo-950">{t(enabled ? "push.onText" : "push.offText")}</p>
      <Button size="sm" variant={enabled ? "outline" : "primary"} className="h-8 shrink-0 px-3 text-xs" isLoading={busy} onClick={() => void toggle()}>
        {t(enabled ? "push.turnOff" : "push.turnOn")}
      </Button>
    </div>
  );
}

/**
 * Sem tela própria: ao abrir o app renova a inscrição (token novo ou outra conta) e,
 * no Android, leva para a sala ao tocar na notificação.
 */
export function PushBridge() {
  const { language } = useI18n();
  const [, setLocation] = useLocation();
  useEffect(() => {
    if (isRankLoggedIn()) void refreshPushSubscription(language);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir o app
  }, []);
  useEffect(() => {
    let stop: () => void = () => undefined;
    void listenNativePushTaps(setLocation).then((off) => (stop = off));
    return () => stop();
  }, [setLocation]);
  return null;
}
