import { useState } from "react";
import { useLocation } from "wouter";
import { Swords } from "lucide-react";
import { BOT_ROSTER } from "@shared/botRoster";
import type { ProfileAccent, ProfileIconId } from "@/lib/playerProfile";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/contexts/i18n-context";
import { decodeChallenge } from "@/lib/challengeLink";
import { nameOrNickname, suggestedNickname } from "@/lib/nickname";
import { prepareChallengeMatch } from "@/lib/offlineMatch";
import { loadProfile, saveProfile } from "@/lib/playerProfile";

/** Página aberta por /desafio/:code: a mesma partida de um amigo, com a pontuação dele a bater. */
export default function Challenge({ code }: { code: string }) {
  const { t, language } = useI18n();
  const [, setLocation] = useLocation();
  const [name, setName] = useState(() => loadProfile().displayName);
  const [link] = useState(() => decodeChallenge(code));

  const start = () => {
    if (!link) return;
    if (name.trim()) saveProfile({ displayName: name });
    setLocation(prepareChallengeMatch(nameOrNickname(name, language), link));
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-indigo-950 p-4 text-white sm:p-6">
      <div className="w-full max-w-md rounded-3xl bg-[#FDFBF7] p-6 text-indigo-950 shadow-2xl sm:p-8">
        <h1 className="font-display text-3xl">{t(link ? "friendChallenge.title" : "friendChallenge.invalid")}</h1>
        {link ? (
          <>
            <p className="mt-2 text-sm text-gray-600">{t("friendChallenge.rule")}</p>
            <div className="mt-4 flex items-center justify-between rounded-2xl bg-indigo-950 px-5 py-3 text-white">
              <span className="text-sm">{t("friendChallenge.goal")}</span>
              <span className="font-display text-4xl text-amber-300" data-testid="challenge-goal">{link.points}</span>
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2" aria-label={t("friendChallenge.bots")}>
              {link.botIds.map((id) => {
                const bot = BOT_ROSTER.find((b) => b.id === id)!;
                return (
                  <li key={id} className="flex items-center gap-2 text-sm font-semibold">
                    <Avatar name={bot.name} isBot compact hideLabel iconId={bot.iconId as ProfileIconId} accent={bot.accent as ProfileAccent} />
                    {bot.name}
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-gray-600">
              {t("bots.botDifficulty")}: {t(`create.difficulty.${link.level}`)}
            </p>
            <div className="mt-5 space-y-2">
              <Label htmlFor="challengeName">{t("join.yourName")}</Label>
              <Input
                id="challengeName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={suggestedNickname(language)}
                className="py-6 text-lg"
              />
            </div>
            <Button className="mt-5 w-full gap-2" onClick={start}>
              <Swords className="h-5 w-5" aria-hidden="true" /> {t("friendChallenge.start")}
            </Button>
          </>
        ) : (
          <p className="mt-2 text-sm text-gray-600">{t("friendChallenge.invalidDesc")}</p>
        )}
        <Button variant="outline" className="mt-2 w-full" onClick={() => setLocation("/")}>
          {t("game.backToHome")}
        </Button>
      </div>
    </div>
  );
}
