import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, Smile } from "lucide-react";
import { Button } from "@/components/Button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useI18n } from "@/contexts/i18n-context";
import { botLineText } from "@/contexts/i18n-bot-lines";
import { cn, COMPACT_ICON_BUTTON } from "@/lib/utils";
import { EMOTE_COOLDOWN_MS, EMOTE_MOTION, EMOTES, getEmoteEmoji, phraseOf, phraseSignal, QUICK_PHRASES, type TableSignal } from "@shared/emotes";
import { featForReward, isRewardUnlocked } from "@shared/matchFeats";
import { useFeats } from "@/lib/feats";

interface EmotePickerProps {
  compact?: boolean;
  onSelect: (emoteId: TableSignal) => void;
}

export function EmotePicker({ compact = false, onSelect }: EmotePickerProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [coolingDown, setCoolingDown] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const feats = useFeats();

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const handleSelect = (emoteId: TableSignal) => {
    onSelect(emoteId);
    setOpen(false);
    setCoolingDown(true);
    timerRef.current = setTimeout(() => setCoolingDown(false), EMOTE_COOLDOWN_MS);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={coolingDown}
          aria-label={t("game.emotes")}
          className={cn(
            "bg-black/20 text-white border-white/20 backdrop-blur-sm hover:bg-black/30",
            compact ? COMPACT_ICON_BUTTON : "h-9 w-9 p-0",
          )}
        >
          <Smile className={compact ? "h-5 w-5" : "h-4 w-4"} />
        </Button>
      </PopoverTrigger>
      {/* Celular deitado tem pouca altura: emotes e frases ficam lado a lado e a caixa rola se precisar */}
      <PopoverContent
        align="start"
        collisionPadding={8}
        className="z-[100] flex max-h-[var(--radix-popover-content-available-height)] w-auto max-w-[calc(100vw-1rem)] flex-col gap-1.5 overflow-y-auto bg-white p-1.5 [@media(max-height:500px)]:flex-row"
      >
        <div className="grid shrink-0 grid-cols-4 content-start gap-1">
          {EMOTES.map((emote) => {
            const unlocked = isRewardUnlocked("emote", emote.id, feats);
            const feat = featForReward("emote", emote.id);
            const label = unlocked ? t(`emote.${emote.id}`) : t("feats.lockedBy", { feat: t(`feats.${feat}.title`) });
            return (
              <button
                key={emote.id}
                type="button"
                aria-label={label}
                title={label}
                disabled={!unlocked}
                onClick={() => handleSelect(emote.id)}
                data-own-sound
                className={cn(
                  "relative flex h-10 w-10 items-center justify-center rounded-lg text-2xl",
                  unlocked ? "hover:bg-indigo-50" : "cursor-not-allowed opacity-40 grayscale",
                )}
              >
                {emote.emoji}
                {!unlocked && <Lock className="absolute bottom-0.5 right-0.5 h-3 w-3 text-gray-700" />}
              </button>
            );
          })}
        </div>
        {/* Chat rápido: frases prontas, cada um lê no próprio idioma */}
        <div
          className="grid grid-cols-2 content-start gap-1 border-t border-gray-100 pt-1.5 [@media(max-height:500px)]:w-56 [@media(max-height:500px)]:border-l [@media(max-height:500px)]:border-t-0 [@media(max-height:500px)]:pl-1.5 [@media(max-height:500px)]:pt-0"
          role="group"
          aria-label={t("chat.title")}
        >
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => handleSelect(phraseSignal(phrase))}
              data-own-sound
              className="min-h-9 rounded-lg bg-gray-50 px-2 py-1 text-left text-xs font-medium text-gray-800 hover:bg-indigo-50"
            >
              {t(`chat.${phrase}`)}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Balão do emote; o pai precisa ser `relative`. */
export function EmoteBubble({ emoteId, className }: { emoteId?: string; className?: string }) {
  const { t, language } = useI18n();
  const quick = emoteId ? phraseOf(emoteId) : undefined;
  const phrase = quick ? t(`chat.${quick}`) : emoteId && botLineText(emoteId, language);
  const emoji = emoteId && !phrase ? getEmoteEmoji(emoteId) : undefined;
  return (
    <AnimatePresence>
      {phrase && (
        <motion.div
          key={emoteId}
          role="status"
          initial={{ opacity: 0, scale: 0.5, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.7, y: -8 }}
          className={cn(
            "pointer-events-none absolute z-50 w-max max-w-[9rem] rounded-2xl bg-white px-2.5 py-1.5 text-xs font-semibold leading-tight text-gray-900 shadow-lg",
            className,
          )}
        >
          {phrase}
        </motion.div>
      )}
      {emoji && (
        <motion.div
          key={emoteId}
          initial={{ opacity: 0, scale: 0.4, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.6, y: -8 }}
          className={cn(
            "pointer-events-none absolute z-50 flex h-10 w-10 items-center justify-center rounded-full bg-white text-2xl shadow-lg",
            className,
          )}
        >
          <span className={cn("inline-block", emoteId && EMOTE_MOTION[emoteId] && `emote-${EMOTE_MOTION[emoteId]}`)}>{emoji}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
