import { useState } from "react";
import { useLocation } from "wouter";
import { Accessibility, ArrowLeft, Download, LifeBuoy, Settings, ShieldCheck, Volume2 } from "lucide-react";
import { AccessibilityOptions } from "@/components/AccessibilityOptions";
import { Button } from "@/components/Button";
import { useInstallPrompt } from "@/components/InstallAppButton";
import { VolumeSettings } from "@/components/VolumeControl";
import { MenuRow } from "@/components/home/MenuRow";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/contexts/i18n-context";
import { APP_VERSION } from "@/lib/appVersion";
import { cn, fit } from "@/lib/utils";

type SettingsPage = "menu" | "sound" | "a11y";

/** Engrenagem do menu inicial: cada opção abre o próprio submenu dentro da mesma janela. */
export function HomeSettingsDialog({ compact }: { compact: boolean }) {
  const { t } = useI18n();
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<SettingsPage>("menu");
  const { available: canInstall, install } = useInstallPrompt();
  const title = page === "sound" ? t("settings.sound") : page === "a11y" ? t("a11y.title") : t("settings.title");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setPage("menu");
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("shrink-0 border border-indigo-200 bg-white/90 text-indigo-900 shadow-md hover:bg-white", compact && "h-8 w-8")}
          aria-label={t("settings.title")}
        >
          <Settings className={fit(compact, "h-4 w-4", "h-5 w-5")} />
        </Button>
      </DialogTrigger>
      <DialogContent
        className={cn(
          "w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl sm:max-w-sm",
          fit(compact, "max-h-[94dvh] w-[min(96vw,26rem)] gap-2 p-3", "max-h-[90dvh] p-4"),
        )}
      >
        <DialogHeader className="flex-row items-center gap-1 space-y-0 pr-6 text-left">
          {page !== "menu" && (
            <Button variant="ghost" size="icon" className="-ml-2 h-8 w-8 shrink-0" onClick={() => setPage("menu")} aria-label={t("home.back")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <DialogTitle className={cn("font-display text-indigo-900", fit(compact, "text-lg", "text-2xl"))}>{title}</DialogTitle>
          <DialogDescription className="sr-only">{t("home.settingsDescription")}</DialogDescription>
        </DialogHeader>

        {page === "menu" && (
          <div className={cn("grid", fit(compact, "gap-1.5", "gap-2"))}>
            <MenuRow compact={compact} icon={Volume2} label={t("settings.sound")} onClick={() => setPage("sound")} />
            <MenuRow compact={compact} icon={Accessibility} label={t("a11y.title")} onClick={() => setPage("a11y")} />
            {canInstall && (
              <MenuRow compact={compact} icon={Download} label={t("install.addToHome")} onClick={() => void install()} />
            )}
            <MenuRow compact={compact} icon={LifeBuoy} label={t("support.title")} onClick={() => setLocation("/suporte")} />
            <MenuRow compact={compact} icon={ShieldCheck} label={t("privacy.title")} onClick={() => setLocation("/privacidade")} />
            <p className="pt-2 text-center text-xs text-gray-500">
              {t("menu.copyright")}
              <br />
              <span className="font-mono" aria-label={`versão ${APP_VERSION}`}>v{APP_VERSION}</span>
            </p>
          </div>
        )}
        {page === "sound" && <VolumeSettings compact={compact} />}
        {page === "a11y" && <AccessibilityOptions showTitle={false} />}
      </DialogContent>
    </Dialog>
  );
}
