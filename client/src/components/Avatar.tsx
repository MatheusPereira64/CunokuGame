import { cn, fit } from "@/lib/utils";
import {
  getProfileAccent,
  getProfileIcon,
  type ProfileAccent,
  type ProfileIconId,
} from "@/lib/playerProfile";
import { FRAME_STYLES, type FrameId } from "@shared/cosmetics";
import type { BotRarity } from "@shared/botRoster";
import { useI18n } from "@/contexts/i18n-context";

interface AvatarProps {
  name: string;
  isBot?: boolean;
  score?: number;
  isActive?: boolean;
  className?: string;
  position?: "top" | "bottom" | "left" | "right";
  /** Variante compacta para assentos de oponente em mesas lotadas */
  compact?: boolean;
  /** Ícone do perfil local (só jogador humano local) */
  iconId?: ProfileIconId;
  accent?: ProfileAccent;
  frameId?: string;
  titleLabel?: string;
  /** Troca a pontuação por outra legenda; null deixa só o nome */
  detail?: string | null;
  /** Só o círculo, para quem mostra o nome por conta própria */
  hideLabel?: boolean;
  /** Raridade do bot do elenco: raros, épicos e lendários ganham um anel colorido */
  rarity?: BotRarity;
}

/** Anel de cada raridade (o comum fica sem anel). */
const RARITY_RING: Record<BotRarity, string> = {
  common: "",
  rare: "ring-4 ring-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.55)]",
  epic: "ring-4 ring-fuchsia-400 shadow-[0_0_16px_rgba(232,121,249,0.6)]",
  seasonal: "ring-4 ring-red-500 shadow-[0_0_18px_rgba(239,68,68,0.7)]",
  legendary: "ring-4 ring-amber-300 shadow-[0_0_22px_rgba(252,211,77,0.85)] animate-pulse",
};

function avatarFace(isBot: boolean | undefined, Icon: ReturnType<typeof getProfileIcon> | null, initials: string, compact?: boolean) {
  // Bots do elenco têm rosto próprio; os antigos, sem ícone, seguem com o robô
  if (isBot && !Icon) return "🤖";
  if (Icon) return <Icon className={cn(fit(compact, "w-5 h-5", "w-7 h-7"))} strokeWidth={2.2} />;
  return initials;
}

function avatarCircleClass(options: {
  compact?: boolean;
  isActive?: boolean;
  isBot?: boolean;
  accentStyle: ReturnType<typeof getProfileAccent> | null;
  frameClass: string;
}) {
  const { compact, isActive, isBot, accentStyle, frameClass } = options;
  return cn(
    "rounded-full border-4 flex items-center justify-center font-bold shadow-lg transition-all duration-300 relative",
    fit(compact, "w-10 h-10 text-sm", "w-16 h-16 text-xl"),
    isActive ? "border-yellow-400 scale-110 shadow-yellow-400/50" : accentStyle?.ring ?? "border-gray-200",
    accentStyle ? `${accentStyle.bg} ${accentStyle.text}` : fit(isBot, "bg-slate-100 text-slate-600", "bg-white text-indigo-900"),
    !isActive && frameClass,
  );
}

export function Avatar({
  name,
  isBot,
  score = 0,
  isActive,
  className,
  position = "bottom",
  compact,
  iconId,
  accent,
  frameId,
  titleLabel,
  hideLabel,
  detail,
  rarity,
}: AvatarProps) {
  const { t } = useI18n();
  const initials = name.slice(0, 2).toUpperCase();
  const accentStyle = accent ? getProfileAccent(accent) : null;
  const Icon = iconId ? getProfileIcon(iconId) : null;
  const frameClass = rarity
    ? RARITY_RING[rarity]
    : frameId && frameId in FRAME_STYLES ? FRAME_STYLES[frameId as FrameId] : "";
  const rarityLabel = rarity && rarity !== "common" ? t(`bots.rarity.${rarity}`) : undefined;

  return (
    <div className={cn("flex flex-col items-center relative", fit(compact, "gap-1", "gap-2"), className)}>
      <div
        className={avatarCircleClass({ compact, isActive, isBot, accentStyle, frameClass })}
        title={rarityLabel}
      >
        {rarityLabel && <span className="sr-only">{rarityLabel}</span>}
        {avatarFace(isBot, Icon, initials, compact)}

        {isActive && (
          <span
            className={cn(
              "absolute bg-yellow-400 text-yellow-900 font-bold rounded-full animate-bounce",
              fit(compact, "-bottom-1.5 px-1.5 py-0 text-[9px]", "-bottom-2 px-2 py-0.5 text-xs")
            )}
          >
            {t("game.turn")}
          </span>
        )}
      </div>

      {!hideLabel && <div
        className={cn(
          "bg-black/60 backdrop-blur-sm rounded-full text-white font-medium border border-white/10 text-center",
          fit(compact, "px-2 py-0.5 text-[10px] max-w-[72px]", "px-3 py-1 text-sm min-w-[80px]")
        )}
      >
        <div className={cn("truncate", fit(compact, "max-w-[64px]", "max-w-[100px]"))}>{name}</div>
        {titleLabel && !compact && (
          <div className="text-[10px] text-amber-200/90 truncate max-w-[100px]">{titleLabel}</div>
        )}
        {detail === undefined ? (
          <>
            {!compact && <div className="text-xs text-yellow-400 font-mono">Score: {score}</div>}
            {compact && <div className="text-[9px] text-yellow-400 font-mono leading-tight">{score} pts</div>}
          </>
        ) : (
          detail && <div className={cn("whitespace-nowrap text-yellow-400", fit(compact, "text-[9px] leading-tight", "text-xs"))}>{detail}</div>
        )}
      </div>}
    </div>
  );
}
