import { Settings } from "lucide-react";
import { Button } from "@/components/Button";
import { TablePeopleSection } from "@/components/game/TablePeople";
import { AccessibilityOptions } from "@/components/AccessibilityOptions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/contexts/i18n-context";

/** Engrenagem com as pessoas da mesa online e a acessibilidade, separada do som e do tema da mesa. */
export function SettingsButton() {
  const { t } = useI18n();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t("settings.title")}>
          <Settings className="h-5 w-5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl p-4 sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("settings.title")}</DialogTitle>
        </DialogHeader>
        <TablePeopleSection />
        <AccessibilityOptions />
      </DialogContent>
    </Dialog>
  );
}
