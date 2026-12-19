import { Accessibility } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PlayingCard } from "@/components/PlayingCard";
import { useI18n } from "@/contexts/i18n-context";
import { saveA11y, useA11y } from "@/lib/accessibility";
import type { Card } from "@shared/schema";

const PREVIEW: Card[] = (["hearts", "diamonds", "clubs", "spades"] as const).map((suit) => ({
  id: `a11y-${suit}`,
  suit,
  rank: "A",
  value: 1,
  isFaceUp: true,
}));

function Option({ id, title, hint, checked, onChange }: { id: string; title: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 bg-white p-2">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-semibold text-gray-900">
          {title}
        </label>
        <p id={`${id}-hint`} className="text-xs text-gray-600">
          {hint}
        </p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-describedby={`${id}-hint`} className="mt-0.5" />
    </div>
  );
}

/** Modo daltônico e menos movimento; o leitor de tela já recebe os avisos da mesa sem ligar nada. */
export function AccessibilityOptions({ showTitle = true }: { showTitle?: boolean } = {}) {
  const { t } = useI18n();
  const a11y = useA11y();
  return (
    <div className="space-y-1.5">
      {showTitle && (
        <Label className="flex items-center gap-1.5">
          <Accessibility className="h-4 w-4" aria-hidden="true" /> {t("a11y.title")}
        </Label>
      )}
      <Option
        id="a11y-colorblind"
        title={t("a11y.colorblind")}
        hint={t("a11y.colorblindHint")}
        checked={a11y.colorblind}
        onChange={(on) => saveA11y({ colorblind: on })}
      />
      {a11y.colorblind && (
        <div className="flex justify-center gap-2" aria-hidden="true">
          {PREVIEW.map((card) => (
            <PlayingCard key={card.id} card={card} animate={false} className="h-[4.5rem] w-12 cursor-default [&_span]:text-sm" />
          ))}
        </div>
      )}
      <Option
        id="a11y-motion"
        title={t("a11y.reduceMotion")}
        hint={t("a11y.reduceMotionHint")}
        checked={a11y.reduceMotion}
        onChange={(on) => saveA11y({ reduceMotion: on })}
      />
    </div>
  );
}
