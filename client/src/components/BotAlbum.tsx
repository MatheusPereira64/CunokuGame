import { useState, type ReactNode } from "react";
import { BookUser, Check, HelpCircle } from "lucide-react";
import { BOT_ROSTER, isBotInSeason, type BotProfile, type BotRarity } from "@shared/botRoster";
import { ALBUM_BOTS, beatenCount, type BotRecord } from "@shared/botCollection";
import { Button } from "@/components/Button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/contexts/i18n-context";
import { useBotCollection } from "@/lib/botCollection";
import { getProfileAccent, getProfileIcon, type ProfileAccent, type ProfileIconId } from "@/lib/playerProfile";
import { cn } from "@/lib/utils";

const RARITIES: readonly BotRarity[] = ["seasonal", "legendary", "epic", "rare", "common"];

const RARITY_TILE: Record<BotRarity, string> = {
  common: "border-gray-300",
  rare: "border-sky-400",
  epic: "border-fuchsia-400",
  legendary: "border-amber-400",
  seasonal: "border-red-500",
};

function BotTile({ bot, record, selected, onSelect }: { bot: BotProfile; record?: BotRecord; selected: boolean; onSelect: () => void }) {
  const { t } = useI18n();
  const Icon = record ? getProfileIcon(bot.iconId as ProfileIconId) : HelpCircle;
  const accent = getProfileAccent(bot.accent as ProfileAccent);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={record ? undefined : t("album.unknown")}
      data-testid={`album-${bot.id}`}
      className={cn(
        "relative flex min-w-0 flex-col items-center gap-1 rounded-xl border-2 p-2 text-center transition-colors",
        RARITY_TILE[bot.rarity],
        selected ? "bg-indigo-50 outline outline-2 outline-indigo-600" : "bg-white hover:bg-gray-50",
      )}
    >
      <span className={cn("flex h-10 w-10 items-center justify-center rounded-full", record ? `${accent.bg} ${accent.text}` : "bg-gray-100 text-gray-400")}>
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <span className={cn("w-full text-[11px] font-semibold leading-tight", record ? "text-gray-900" : "text-gray-500")}>{record ? bot.name : "???"}</span>
      {!!record?.beaten && (
        <span className="absolute right-1 top-1 rounded-full bg-emerald-600 p-0.5 text-white">
          <Check className="h-3 w-3" aria-hidden="true" />
          <span className="sr-only">{t("album.beaten")}</span>
        </span>
      )}
    </button>
  );
}

/** Bot escolhido no álbum: quem é, como joga e o seu placar contra ele. */
function BotDetail({ bot, record }: { bot: BotProfile; record?: BotRecord }) {
  const { t } = useI18n();
  return (
    <div className="sticky -top-4 z-10 min-h-[5.5rem] rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-950 shadow-sm" aria-live="polite">
      <p className="font-bold">
        {record ? bot.name : t("album.unknown")}
        <span className="ml-2 text-xs font-semibold text-indigo-700">{t(`bots.rarity.${bot.rarity}`)}</span>
      </p>
      <p>{record ? t(`bots.about.${bot.id}`) : t(`album.where.${bot.rarity}`)}</p>
      {record && <p className="mt-1 text-xs text-indigo-800">{t("album.record", { met: String(record.met), beaten: String(record.beaten) })}</p>}
    </div>
  );
}

/** Álbum dos bots: quem você já enfrentou e venceu neste aparelho. */
export function BotAlbum() {
  const { t } = useI18n();
  const collection = useBotCollection();
  // O bot de evento some do álbum fora da época, a não ser que você já o conheça
  const bots = BOT_ROSTER.filter((bot) => isBotInSeason(bot) || collection[bot.id]);
  const [selectedId, setSelectedId] = useState(() => (bots.find((bot) => collection[bot.id]) ?? bots[0]).id);
  const selected = bots.find((bot) => bot.id === selectedId) ?? bots[0];

  return (
    <div className="space-y-3">
      <BotDetail bot={selected} record={collection[selected.id]} />
      {RARITIES.map((rarity) => {
        const group = bots.filter((bot) => bot.rarity === rarity);
        if (group.length === 0) return null;
        return (
          <section key={rarity}>
            <h3 className="mb-1.5 text-xs font-bold text-gray-700">{t(`album.group.${rarity}`)}</h3>
            <div className="grid grid-cols-4 gap-2">
              {group.map((bot) => (
                <BotTile key={bot.id} bot={bot} record={collection[bot.id]} selected={bot.id === selected.id} onSelect={() => setSelectedId(bot.id)} />
              ))}
            </div>
          </section>
        );
      })}
      <p className="text-[11px] text-gray-600">{t("album.prizes")}</p>
    </div>
  );
}

/** Botão do menu inicial que abre o álbum. */
export function BotAlbumButton({ triggerClassName, iconClassName, trigger }: { triggerClassName?: string; iconClassName?: string; trigger?: ReactNode }) {
  const { t } = useI18n();
  const collection = useBotCollection();
  return (
    <Dialog>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="secondary" size="lg" className={triggerClassName}>
            <BookUser className={iconClassName} aria-hidden="true" /> {t("album.title")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl p-4 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("album.title")}</DialogTitle>
          <DialogDescription>{t("album.progress", { beaten: String(beatenCount(collection)), total: String(ALBUM_BOTS.length) })}</DialogDescription>
        </DialogHeader>
        <BotAlbum />
      </DialogContent>
    </Dialog>
  );
}

/** Fim de jogo: bots vencidos pela primeira vez nesta partida. */
export function AlbumNews({ ids }: { ids: readonly string[] }) {
  const { t } = useI18n();
  const names = BOT_ROSTER.filter((bot) => ids.includes(bot.id)).map((bot) => bot.name);
  if (names.length === 0) return null;
  return (
    <div className="mb-3 flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 p-2 text-left text-sm text-indigo-950" data-testid="album-news">
      <BookUser className="h-5 w-5 shrink-0 text-indigo-600" aria-hidden="true" />
      <span>{t("album.news", { names: names.join(", ") })}</span>
    </div>
  );
}
