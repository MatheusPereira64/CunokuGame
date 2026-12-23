import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/Button";
import { useI18n } from "@/contexts/i18n-context";
import { useToast } from "@/hooks/use-toast";
import { applyChristmasTable, closeChristmasOffer, shouldOfferChristmas, subscribeTableTheme } from "@/lib/tableTheme";
import { cn } from "@/lib/utils";

/** Faixa do evento de Natal no menu: usa ou dispensa com um toque, e só volta no ano seguinte. */
export function ChristmasOffer({ className }: { className?: string }) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [show, setShow] = useState(shouldOfferChristmas);
  useEffect(() => subscribeTableTheme(() => setShow(shouldOfferChristmas())), []);
  if (!show) return null;

  const close = () => {
    closeChristmasOffer();
    setShow(false);
  };

  return (
    <div className={cn("flex items-center gap-2 rounded-xl border border-red-200 bg-white/90 py-1.5 pl-3 pr-1 shadow-sm", className)}>
      <span className="min-w-0 flex-1 text-left leading-tight">
        <span className="block text-sm font-bold text-red-800">{t("season.christmasTitle")}</span>
        <span className="block text-xs text-gray-600">{t("season.christmasText")}</span>
      </span>
      <Button
        size="sm"
        onClick={() => {
          applyChristmasTable();
          close();
          toast({ title: t("season.christmasOn"), description: t("season.christmasOnDesc") });
        }}
      >
        {t("season.use")}
      </Button>
      <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={close} aria-label={t("season.dismiss")}>
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
