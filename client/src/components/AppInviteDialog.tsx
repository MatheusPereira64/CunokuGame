import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/Button";
import { useI18n } from "@/contexts/i18n-context";
import { isNativeApp } from "@/lib/gameServer";
import { loadProfile } from "@/lib/playerProfile";
import { latestAppRelease, readyForInvite, refreshIfBehindRelease, snoozeInvite } from "@/lib/webRelease";

/** Espera o menu aparecer antes de convidar: ninguém gosta de pop-up na cara. */
const INVITE_DELAY_MS = 2500;

function deviceKind(): "android" | "iphone" | "other" {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iphone";
  return "other";
}

/** O site já foi aberto pelo ícone da tela de início. */
function openedFromHomeScreen(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

type Invite = { kind: "android"; url: string } | { kind: "iphone" };

async function inviteForDevice(): Promise<Invite | null> {
  const device = deviceKind();
  if (device === "iphone") return { kind: "iphone" };
  if (device !== "android") return null;
  const url = (await latestAppRelease())?.downloads.android;
  return url ? { kind: "android", url } : null;
}

/**
 * Só no navegador do celular, para quem já jogou: no Android oferece o APK, no iPhone ensina a pôr
 * na tela de início. O site está sempre na versão mais nova, então aqui nunca se oferece "baixar atualização".
 */
export function AppInviteDialog() {
  const { t } = useI18n();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isNativeApp() || openedFromHomeScreen() || !readyForInvite(loadProfile().stats.gamesPlayed)) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void inviteForDevice().then((found) => {
        // Com outra janela aberta a pessoa já está fazendo algo: o convite fica para a próxima visita
        if (cancelled || !found || document.querySelector("[role=dialog]")) return;
        setInvite(found);
        setOpen(true);
      });
    }, INVITE_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  if (!invite) return null;

  const close = () => {
    snoozeInvite();
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <DialogContent className="max-h-[min(92dvh,28rem)] overflow-y-auto border-indigo-200 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-indigo-900">
            <span aria-hidden="true">🎴</span>
            {t(invite.kind === "android" ? "appInvite.title" : "appInvite.iphoneTitle")}
          </DialogTitle>
          <DialogDescription className="pt-1 text-left">
            {t(invite.kind === "android" ? "appInvite.message" : "appInvite.iphoneMessage")}
          </DialogDescription>
        </DialogHeader>
        {invite.kind === "android" ? (
          <Button
            className="w-full"
            onClick={() => {
              window.open(invite.url, "_blank", "noopener,noreferrer");
              close();
            }}
          >
            <Smartphone className="mr-2 h-4 w-4" />
            {t("appInvite.android")}
          </Button>
        ) : (
          <p className="text-sm text-gray-700">{t("install.iosHint")}</p>
        )}
        <DialogFooter>
          <Button variant="ghost" className="w-full sm:w-auto" onClick={close}>
            {t("appInvite.later")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Só no navegador: se a página abriu atrás da última release, busca a nova e recarrega. */
export function WebFreshness() {
  useEffect(() => {
    if (isNativeApp()) return;
    const timer = window.setTimeout(() => {
      void latestAppRelease().then((release) => {
        if (release) void refreshIfBehindRelease(release.tag);
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}
