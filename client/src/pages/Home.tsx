import { useState, useEffect } from "react";
import { DEFAULT_RULES, newTournament, type RoomRules } from "@shared/roomRules";
import { RoomRulesPanel } from "@/components/game/RoomRulesPanel";
import { FriendsDialog } from "@/components/FriendsDialog";
import { createTutorialGame } from "@/utils/tutorialGame";
import { OfflineNotice } from "@/components/OfflineNotice";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { Button } from "@/components/Button";
import { useCreateRoom, useJoinRoom, fetchLanInfo } from "@/hooks/use-rooms";
import { useToast } from "@/hooks/use-toast";
import { Spade, Heart, Club, Diamond, ArrowRight, Gamepad2, Users, Bot, Languages, Wifi, Cloud, ArrowLeft, ArrowUp, Eye } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createOfflineGame } from "@/utils/localGame";
import { audioManager } from "@/utils/audioManager";
import { VolumeControl } from "@/components/VolumeControl";
import { TableThemeButton } from "@/components/TableThemePicker";
import { SettingsButton } from "@/components/SettingsButton";
import { WeeklyChallengesButton } from "@/components/WeeklyChallenges";
import { BotAlbumButton } from "@/components/BotAlbum";
import { HomeFeatures } from "@/components/HomeFeatures";
import { RulesDialog } from "@/components/RulesDialog";
import { InstallAppButton } from "@/components/InstallAppButton";
import { AppInviteDialog } from "@/components/AppInviteDialog";
import { ProfileDialog } from "@/components/ProfileDialog";
import { HistoryDialog } from "@/components/HistoryDialog";
import { DailyChallengeDialog } from "@/components/DailyChallengeDialog";
import { LeagueDialog } from "@/components/LeagueDialog";
import { LeaderboardDialog } from "@/components/LeaderboardDialog";
import { useI18n, type Language } from "@/contexts/i18n-context";
import { useIsCompactGame, useIsPortrait, unlockOrientation } from "@/hooks/use-landscape";
import { cn, fit } from "@/lib/utils";
import { loadProfile, saveProfile } from "@/lib/playerProfile";
import { fetchRankMe, isRankLoggedIn } from "@/lib/rankAuth";
import { APP_VERSION } from "@/lib/appVersion";
import { loadStyleStats, nameMirrorBots } from "@/lib/playStyle";
import { styleIsReady } from "@shared/botStyle";
import { botPool } from "@shared/botRoster";
import {
  clearServerBase,
  isLikelyLocalHost,
  isNativeApp,
  normalizeServerBase,
  setLanJoinUrl,
  setNetworkMode,
  setServerBase,
  DEFAULT_CLOUD_SERVER,
  type NetworkMode,
} from "@/lib/gameServer";

type Notice = (opts: { title: string; description?: string; variant?: "destructive" }) => void;
type Translate = (key: string) => string;

/**
 * "professor" só existe no menu: os bots jogam no médio e o Professor comenta as jogadas.
 * "mirror" (Reflexo): os bots copiam o seu estilo, guardado no aparelho.
 */
type MenuDifficulty = "easy" | "medium" | "hard" | "professor" | "tutorial" | "mirror";

function botLevel(difficulty: MenuDifficulty): "easy" | "medium" | "hard" {
  if (difficulty === "mirror") return "hard";
  return difficulty === "professor" || difficulty === "tutorial" ? "medium" : difficulty;
}

function startOfflineBots(args: {
  name: string;
  rules: RoomRules;
  botCount: number;
  botDifficulty: MenuDifficulty;
  setLocation: (path: string) => void;
  toast: Notice;
  t: Translate;
}) {
  try {
    const level = botLevel(args.botDifficulty);
    // Tutorial: um bot só e as primeiras compras arrumadas para ensinar
    const tutorial = args.botDifficulty === "tutorial";
    const { gameState, playerId } = tutorial ? createTutorialGame(args.name) : createOfflineGame(args.name, args.botCount, level, { rules: args.rules, tournament: newTournament(args.rules.tournamentTarget) });
    if (!gameState?.players?.length) throw new Error("Failed to create game state");
    if (args.botDifficulty === "mirror") nameMirrorBots(gameState, args.t("bots.mirrorName"));
    sessionStorage.setItem(`offline_game_${playerId}`, JSON.stringify(gameState));
    sessionStorage.setItem(`offline_player_${playerId}`, playerId);
    sessionStorage.setItem(`offline_difficulty_${playerId}`, level);
    if (args.botDifficulty === "professor") sessionStorage.setItem(`offline_professor_${playerId}`, "1");
    if (args.botDifficulty === "mirror") sessionStorage.setItem(`offline_mirror_${playerId}`, "1");
    if (tutorial) sessionStorage.setItem(`offline_tutorial_${playerId}`, "1");
    setTimeout(() => {
      args.setLocation(`/game/offline?player=${playerId}&mode=offline`);
    }, 100);
  } catch (err: any) {
    console.error("Error creating offline game:", err);
    args.toast({ title: args.t("error.generic"), description: err.message || args.t("error.failedToStart"), variant: "destructive" });
  }
}

async function prepareCreateNetwork(mode: NetworkMode, toast: Notice, t: Translate) {
  if (mode !== "lan") {
    if (isNativeApp()) setServerBase(DEFAULT_CLOUD_SERVER);
    else clearServerBase();
    setLanJoinUrl(null);
    setNetworkMode("server");
    return true;
  }
  if (!isLikelyLocalHost()) {
    toast({ title: t("create.lanNeedLocalHost"), description: t("create.lanNeedLocalHostDesc"), variant: "destructive" });
    return false;
  }
  try {
    const lan = await fetchLanInfo();
    const preferred =
      lan.joinBaseUrls.find((u) => u.includes(window.location.hostname)) ||
      lan.joinBaseUrls[0] ||
      window.location.origin;
    clearServerBase();
    setLanJoinUrl(preferred);
    setNetworkMode("lan");
    return true;
  } catch (err: any) {
    toast({ title: t("error.generic"), description: err.message || t("create.lanInfoFailed"), variant: "destructive" });
    return false;
  }
}

/** Música do menu, com novas tentativas porque o WebView libera o autoplay um pouco depois. */
function useMenuMusic() {
  // Menu livre em portrait/landscape; libera trava se veio da partida
  useEffect(() => {
    let cancelled = false;

    const startMenuMusic = () => {
      if (!cancelled) audioManager.playMenuMusic();
    };

    void unlockOrientation();
    startMenuMusic();

    // Retries: WebView aplica autoplay um pouco depois; mp3 pode ainda estar carregando
    const delays = [50, 200, 500, 1000, 2000, 4000];
    const timers = delays.map((ms) => window.setTimeout(startMenuMusic, ms));

    const onVisible = () => {
      if (document.visibilityState === "visible") startMenuMusic();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", startMenuMusic);

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", startMenuMusic);
      audioManager.stopAllMusic();
    };
  }, []);
}

/** Escolhe o servidor da sala (nuvem ou o host da Wi-Fi local). Falso se o endereço for inválido. */
function applyJoinServer(hostAddress: string, toast: Notice, t: Translate): boolean {
  if (!hostAddress.trim()) {
    if (isNativeApp()) setServerBase(DEFAULT_CLOUD_SERVER);
    else clearServerBase();
    setLanJoinUrl(null);
    setNetworkMode("server");
    return true;
  }
  const normalized = normalizeServerBase(hostAddress);
  if (!normalized) {
    toast({ title: t("join.invalidHost"), description: t("join.invalidHostDesc"), variant: "destructive" });
    return false;
  }
  setServerBase(normalized);
  setLanJoinUrl(normalized);
  setNetworkMode("lan");
  return true;
}

export default function Home() {
  useMenuMusic();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { t, language, setLanguage } = useI18n();
  const isPortrait = useIsPortrait();
  const isCompactGame = useIsCompactGame();
  // Layout lado a lado só em paisagem (mobile horizontal); vertical mantém o menu empilhado
  const isLandscapeMenu = isCompactGame && !isPortrait;
  const menuBtnClass = cn(
    "w-full",
    fit(isLandscapeMenu, "text-sm px-3 py-3 h-auto min-h-0", "text-lg py-6 h-auto sm:text-xl sm:py-8")
  );
  const menuIconClass = cn(fit(isLandscapeMenu, "mr-2 w-4 h-4", "mr-3 w-5 h-5 sm:w-6 sm:h-6"));
  /** Dialog encaixa em tela baixa (celular deitado) sem cortar o botão de ação */
  const dialogContentClass = cn(
    "sm:max-w-md",
    fit(isLandscapeMenu, "w-[min(96vw,34rem)] max-h-[min(94dvh,28rem)] p-3 gap-2 overflow-hidden flex flex-col", "overflow-visible")
  );
  const dialogBodyClass = cn(
    fit(isLandscapeMenu, "min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-2 py-1 pr-1", "space-y-4 py-4 overflow-visible")
  );
  const dialogInputClass = cn(fit(isLandscapeMenu, "text-sm h-9 py-1.5", "text-lg py-6"));
  const dialogSelectClass = cn(
    "w-full",
    fit(isLandscapeMenu, "text-sm h-9 py-1.5", "text-lg py-6")
  );
  /** Os dois botões lado a lado no retrato; na paisagem viram botões do menu */
  const pairBtnClass = fit(isLandscapeMenu, menuBtnClass, "w-full text-base py-6 h-auto");
  const pairIconClass = fit(isLandscapeMenu, menuIconClass, "mr-2 w-5 h-5");
  const dialogHeaderClass = cn(fit(isLandscapeMenu, "space-y-0.5 pr-6 text-left", ""));
  const dialogDescClass = cn(fit(isLandscapeMenu, "text-xs leading-snug line-clamp-2", ""));
  const dialogCtaClass = cn("w-full", fit(isLandscapeMenu, "mt-2 h-9 text-sm", "mt-4"));
  const [languageOpen, setLanguageOpen] = useState(false);
  const [name, setName] = useState(() => loadProfile().displayName);
  const [roomCode, setRoomCode] = useState("");
  const [gameMode, setGameMode] = useState<"multiplayer" | "vs_bots">("multiplayer");
  const [botDifficulty, setBotDifficulty] = useState<MenuDifficulty>("medium");
  const [botCount, setBotCount] = useState<number>(2);
  const [botCountOpen, setBotCountOpen] = useState(false);
  const christmasBot = botPool("easy").some((bot) => bot.rarity === "seasonal");
  const [botRules, setBotRules] = useState<RoomRules>(DEFAULT_RULES);
  const [botDifficultyOpen, setBotDifficultyOpen] = useState(false);
  // Novos estados para Create New Game
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [includeBots, setIncludeBots] = useState<boolean>(false);
  const [maxPlayersOpen, setMaxPlayersOpen] = useState(false);
  const [createStep, setCreateStep] = useState<"network" | "form">("network");
  const [networkChoice, setNetworkChoice] = useState<NetworkMode | null>(null);
  const [hostAddress, setHostAddress] = useState("");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [showNameHint, setShowNameHint] = useState(false);

  useEffect(() => {
    if (!isRankLoggedIn()) return;
    let cancelled = false;
    void fetchRankMe()
      .then((rp) => {
        if (!cancelled && rp) setName(loadProfile().displayName);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // O nome digitado em qualquer janela do menu fica salvo para a próxima vez
  useEffect(() => {
    if (name.trim() && name.trim() !== loadProfile().displayName) saveProfile({ displayName: name });
  }, [name]);

  const createRoom = useCreateRoom();
  const joinRoom = useJoinRoom();

  const resetCreateDialog = () => {
    setCreateStep("network");
    setNetworkChoice(null);
  };

  const handleCreate = async () => {
    if (!name) return toast({ title: t("error.nameRequired"), description: t("error.nameRequiredDesc"), variant: "destructive" });
    if (gameMode === "vs_bots") {
      startOfflineBots({ name, rules: botRules, botCount, botDifficulty, setLocation, toast, t });
      return;
    }
    const mode: NetworkMode = networkChoice || "server";
    const ready = await prepareCreateNetwork(mode, toast, t);
    if (!ready) return;
    try {
      const result = await createRoom.mutateAsync({
        name,
        gameMode: "multiplayer",
        maxPlayers,
        botCount: includeBots ? botCount : 0,
        botDifficulty: includeBots ? botLevel(botDifficulty) : undefined,
      });
      sessionStorage.setItem(`player_${result.code}`, result.playerId);
      sessionStorage.setItem(`playerName_${result.code}`, name);
      sessionStorage.setItem(`hostId_${result.code}`, result.playerId);
      setCreateDialogOpen(false);
      setLocation(`/game/${result.code}?player=${result.playerId}`);
    } catch (err: any) {
      toast({ title: t("error.generic"), description: err.message, variant: "destructive" });
    }
  };

  const applyJoinNetwork = () => applyJoinServer(hostAddress, toast, t);

  /** Assistir uma sala: não precisa de nome nem ocupa vaga. */
  const handleWatch = () => {
    const code = roomCode.trim().toUpperCase();
    if (!code) return toast({ title: t("error.missingDetails"), description: t("watch.needCode"), variant: "destructive" });
    if (!applyJoinNetwork()) return;
    setLocation(`/game/${code}?watch=1`);
  };

  const handleJoin = async () => {
    if (!name || !roomCode) return toast({ title: t("error.missingDetails"), description: t("error.missingDetailsDesc"), variant: "destructive" });
    if (!applyJoinNetwork()) return;

    try {
      const result = await joinRoom.mutateAsync({ name, code: roomCode });
      sessionStorage.setItem(`player_${result.code}`, result.playerId);
      sessionStorage.setItem(`playerName_${result.code}`, name);
      setLocation(`/game/${result.code}?player=${result.playerId}`);
    } catch (err: any) {
      toast({ title: t("error.generic"), description: err.message, variant: "destructive" });
    }
  };

  return (
    <div
      className={cn(
        "flex justify-center relative",
        // Deitado em tela baixa o menu não cabe inteiro: rola em vez de ficar cortado sob a barra do topo
        fit(isLandscapeMenu, "h-[100dvh] min-h-0 items-start overflow-x-hidden overflow-y-auto p-2 pt-12 pb-2", "min-h-[100dvh] items-center overflow-hidden px-4 pt-20 pb-8 max-sm:pt-28")
      )}
    >
      <div
        className={cn(
          "absolute inset-x-0 top-0 z-20 flex items-start justify-between",
          fit(isLandscapeMenu, "gap-1.5 p-2", "gap-2 p-3 sm:p-4 max-[359px]:gap-1 max-[359px]:p-2")
        )}
      >
        <Select
          value={language}
          onValueChange={(value: Language) => {
            setLanguage(value);
            setLanguageOpen(false);
          }}
          open={languageOpen}
          onOpenChange={setLanguageOpen}
        >
          <SelectTrigger
            className={cn(
              "shrink-0 bg-white/90 text-indigo-900 border-indigo-200 hover:bg-white shadow-md",
              fit(isLandscapeMenu, "w-[118px] h-8 text-xs", "h-10 w-[140px] max-[440px]:w-auto max-[440px]:gap-1 max-[440px]:px-2.5")
            )}
            aria-label={t(`lang.${language}`)}
          >
            <Languages className={cn("mr-2 max-[440px]:mr-0", fit(isLandscapeMenu, "h-3.5 w-3.5", "h-4 w-4"))} />
            <span className={cn(fit(isLandscapeMenu, "", "max-[440px]:!hidden"))}>
              <SelectValue />
            </span>
            {!isLandscapeMenu && (
              <span className="!hidden max-[440px]:!inline font-semibold uppercase">{language}</span>
            )}
          </SelectTrigger>
          <SelectContent position="popper" className="z-[100] bg-white" sideOffset={5}>
            <SelectItem value="pt">{t("lang.pt")}</SelectItem>
            <SelectItem value="es">{t("lang.es")}</SelectItem>
            <SelectItem value="en">{t("lang.en")}</SelectItem>
          </SelectContent>
        </Select>

      {/* No celular em pé os botões não cabem numa linha: viram duas, alinhadas à direita.
          A do perfil fica embaixo para a dica do nome não cobrir os outros botões */}
      <div
        className={cn(
          "flex shrink-0 items-center justify-end",
          fit(isLandscapeMenu, "gap-1.5", "gap-2 max-sm:flex-col-reverse max-sm:items-end")
        )}
      >
        <div className={cn("flex shrink-0 items-center [&_button]:shrink-0", fit(isLandscapeMenu, "gap-1.5", "gap-2 max-[359px]:gap-1"))}>
          <InstallAppButton compact={isLandscapeMenu} />
          <AppInviteDialog />
          <HistoryDialog compact={isLandscapeMenu} />
          <FriendsDialog compact={isLandscapeMenu} />
          <LeaderboardDialog compact={isLandscapeMenu} />
          <div className="relative shrink-0">
            {showNameHint && (
              <div
                className={cn(
                  "absolute left-1/2 top-full z-30 mt-2 -translate-x-1/2 flex flex-col items-center pointer-events-none w-36",
                  // Perfil encostado na borda direita: a dica centralizada sairia da tela
                  !isLandscapeMenu && "max-sm:left-auto max-sm:right-0 max-sm:translate-x-0 max-sm:items-end"
                )}
              >
                <ArrowUp className={cn("h-7 w-7 text-amber-500 animate-bounce drop-shadow", !isLandscapeMenu && "max-sm:mr-1.5")} />
                <span className="mt-1 rounded-lg bg-amber-500 px-2 py-1 text-center text-xs font-semibold text-amber-950 shadow-md">
                  {t("queue.nameHint")}
                </span>
              </div>
            )}
            <ProfileDialog
              compact={isLandscapeMenu}
              highlight={showNameHint}
              onSaved={(p) => {
                if (p.displayName) setName(p.displayName);
                if (p.displayName.trim()) setShowNameHint(false);
              }}
            />
          </div>
        </div>
        <div
          className={cn(
            "flex shrink-0 items-center [&_button]:shrink-0 [&_button]:bg-white/90 [&_button]:text-indigo-900 [&_button]:border [&_button]:border-indigo-200 [&_button]:hover:bg-white [&_button]:shadow-md",
            fit(isLandscapeMenu, "gap-1.5 [&_button]:h-8 [&_button]:w-8 [&_button]:p-0", "gap-2 max-[359px]:gap-1")
          )}
        >
          <VolumeControl />
          <TableThemeButton />
          <WeeklyChallengesButton />
          <SettingsButton />
        </div>
      </div>
      </div>

      {/* Decorative Background Elements */}
      {!isLandscapeMenu && (
        <div className="absolute inset-0 pointer-events-none">
          <Spade className="absolute top-10 left-10 w-32 h-32 text-indigo-900/5 rotate-12" />
          <Heart className="absolute bottom-10 right-10 w-40 h-40 text-red-900/5 -rotate-12" />
          <Club className="absolute top-20 right-20 w-24 h-24 text-indigo-900/5 rotate-45" />
          <Diamond className="absolute bottom-20 left-20 w-28 h-28 text-red-900/5 -rotate-45" />
        </div>
      )}

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn(
          "w-full relative z-10",
          fit(isLandscapeMenu, "my-auto max-w-3xl flex flex-row items-center gap-5 px-1", "max-w-md")
        )}
      >
        <div className={cn("text-center", fit(isLandscapeMenu, "mb-0 shrink-0 text-left w-[38%] max-w-[14rem]", "mb-8 sm:mb-12"))}>
          <motion.div
            initial={{ scale: 0.8 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200 }}
            className={cn("inline-block", fit(isLandscapeMenu, "w-full", ""))}
          >
            <h1
              className={cn(
                "font-black text-indigo-900 tracking-tighter",
                fit(isLandscapeMenu, "text-4xl mb-1", "text-6xl md:text-8xl mb-2")
              )}
              style={{ fontFamily: 'Noto Serif JP' }}
            >
              {t("menu.title")}
            </h1>
            <div className={cn("bg-red-600 w-full rounded-full", fit(isLandscapeMenu, "h-1", "h-2"))} />
          </motion.div>
          <p
            className={cn(
              "text-gray-600 font-medium",
              fit(isLandscapeMenu, "mt-1.5 text-xs leading-snug", "mt-4 text-xl")
            )}
          >
            {t("menu.subtitle")}
          </p>
          <OfflineNotice compact={isLandscapeMenu} />
        </div>

        <div className={cn("flex-1 min-w-0", fit(isLandscapeMenu, "grid grid-cols-2 gap-2", "grid gap-4 sm:gap-6"))}>
          <Dialog
            open={createDialogOpen}
            onOpenChange={(open) => {
              setCreateDialogOpen(open);
              if (open) {
                setGameMode("multiplayer");
                resetCreateDialog();
              }
            }}
          >
            <DialogTrigger asChild>
              <Button variant="primary" size="lg" className={menuBtnClass}>
                <Gamepad2 className={menuIconClass} /> {t("menu.createGame")}
              </Button>
            </DialogTrigger>
            <DialogContent className={dialogContentClass}>
              <DialogHeader className={dialogHeaderClass}>
                <DialogTitle className={cn("font-display text-indigo-900", fit(isLandscapeMenu, "text-lg", "text-2xl"))}>
                  {t(createStep === "network" ? "create.networkTitle" : "create.title")}
                </DialogTitle>
                <DialogDescription className={dialogDescClass}>
                  {createStep === "network" ? t("create.networkDescription") : t("create.description")}
                </DialogDescription>
              </DialogHeader>

              {createStep === "network" ? (
                <div className={cn(dialogBodyClass, fit(isLandscapeMenu, "grid grid-cols-2 gap-2 space-y-0", ""))}>
                  <button
                    type="button"
                    className={cn(
                      "w-full text-left rounded-xl border-2 border-indigo-200 hover:border-indigo-500 bg-white transition-colors",
                      fit(isLandscapeMenu, "p-2.5", "p-4")
                    )}
                    onClick={() => {
                      setNetworkChoice("lan");
                      setCreateStep("form");
                    }}
                  >
                    <div className={cn("flex items-start", fit(isLandscapeMenu, "gap-2", "gap-3"))}>
                      <div className={cn("rounded-lg bg-indigo-100 text-indigo-800", fit(isLandscapeMenu, "p-1.5", "p-2"))}>
                        <Wifi className={fit(isLandscapeMenu, "w-4 h-4", "w-5 h-5")} />
                      </div>
                      <div>
                        <div className={cn("font-bold text-indigo-900", fit(isLandscapeMenu, "text-sm", ""))}>{t("create.networkLan")}</div>
                        <p className={cn("text-gray-600", fit(isLandscapeMenu, "text-[11px] mt-0.5 leading-snug", "text-sm mt-1"))}>
                          {t("create.networkLanDesc")}
                        </p>
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "w-full text-left rounded-xl border-2 border-red-200 hover:border-red-500 bg-white transition-colors",
                      fit(isLandscapeMenu, "p-2.5", "p-4")
                    )}
                    onClick={() => {
                      setNetworkChoice("server");
                      setCreateStep("form");
                    }}
                  >
                    <div className={cn("flex items-start", fit(isLandscapeMenu, "gap-2", "gap-3"))}>
                      <div className={cn("rounded-lg bg-red-100 text-red-700", fit(isLandscapeMenu, "p-1.5", "p-2"))}>
                        <Cloud className={fit(isLandscapeMenu, "w-4 h-4", "w-5 h-5")} />
                      </div>
                      <div>
                        <div className={cn("font-bold text-indigo-900", fit(isLandscapeMenu, "text-sm", ""))}>{t("create.networkServer")}</div>
                        <p className={cn("text-gray-600", fit(isLandscapeMenu, "text-[11px] mt-0.5 leading-snug", "text-sm mt-1"))}>
                          {t("create.networkServerDesc")}
                        </p>
                      </div>
                    </div>
                  </button>
                </div>
              ) : (
              <div className={dialogBodyClass}>
                <button
                  type="button"
                  className="inline-flex items-center text-sm text-indigo-700 hover:text-indigo-900 font-medium"
                  onClick={() => setCreateStep("network")}
                >
                  <ArrowLeft className="w-4 h-4 mr-1" />
                  {t("create.backToNetwork")}
                </button>
                {networkChoice === "lan" && (
                  <div className={cn(
                    "rounded-lg bg-amber-50 border border-amber-200 text-amber-800",
                    fit(isLandscapeMenu, "px-2 py-1 text-xs", "px-3 py-2 text-sm")
                  )}>
                    {t("create.lanHint")}
                  </div>
                )}
                <div className={cn(fit(isLandscapeMenu, "grid grid-cols-2 gap-2", "space-y-4"))}>
                  <div className="space-y-1.5">
                    <Label htmlFor="hostName">{t("create.yourName")}</Label>
                    <Input 
                      id="hostName" 
                      placeholder={t("create.namePlaceholder")} 
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={dialogInputClass}
                    />
                  </div>
                  
                  <div className="space-y-1.5">
                    <Label htmlFor="maxPlayers">{t("create.maxPlayers")}</Label>
                    <Select 
                      value={maxPlayers.toString()} 
                      onValueChange={(value) => {
                        const newMax = Number.parseInt(value);
                        setMaxPlayers(newMax);
                        // Ajusta botCount se necessário
                        if (botCount > newMax - 1) {
                          setBotCount(newMax - 1);
                        }
                        setMaxPlayersOpen(false);
                      }}
                      open={maxPlayersOpen}
                      onOpenChange={(open) => {
                        setMaxPlayersOpen(open);
                        if (open) {
                          setBotCountOpen(false);
                          setBotDifficultyOpen(false);
                        }
                      }}
                    >
                      <SelectTrigger id="maxPlayers" className={dialogSelectClass}>
                        <SelectValue placeholder={t("create.maxPlayers")} />
                      </SelectTrigger>
                      <SelectContent 
                        position="popper"
                        className="z-[100] auto-height bg-white"
                        sideOffset={5}
                      >
                        <SelectItem value="2">2 {t("create.players")}</SelectItem>
                        <SelectItem value="3">3 {t("create.players")}</SelectItem>
                        <SelectItem value="4">4 {t("create.players")}</SelectItem>
                        <SelectItem value="5">5 {t("create.players")}</SelectItem>
                        <SelectItem value="6">6 {t("create.players")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="includeBots"
                      checked={includeBots}
                      onChange={(e) => setIncludeBots(e.target.checked)}
                      className="w-4 h-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500"
                    />
                    <Label htmlFor="includeBots" className="cursor-pointer">
                      {t("create.addBots")}
                    </Label>
                  </div>
                </div>

                {includeBots && (
                  <div className={cn(fit(isLandscapeMenu, "grid grid-cols-2 gap-2", "space-y-4"))}>
                    <div className="space-y-1.5">
                      <Label htmlFor="createBotCount">
                        {t("create.botCount").replace("{max}", (maxPlayers - 1).toString())}
                      </Label>
                      <Select 
                        value={Math.min(botCount, maxPlayers - 1).toString()} 
                        onValueChange={(value) => {
                          const newCount = Number.parseInt(value);
                          setBotCount(Math.min(newCount, maxPlayers - 1));
                          setBotCountOpen(false);
                        }}
                        open={botCountOpen}
                        onOpenChange={(open) => {
                          setBotCountOpen(open);
                          if (open) {
                            setMaxPlayersOpen(false);
                            setBotDifficultyOpen(false);
                          }
                        }}
                      >
                        <SelectTrigger id="createBotCount" className={dialogSelectClass}>
                          <SelectValue placeholder={t("create.botCount")} />
                        </SelectTrigger>
                        <SelectContent 
                          position="popper"
                          className="z-[100] auto-height bg-white"
                          sideOffset={5}
                        >
                          {Array.from({ length: Math.min(maxPlayers - 1, 5) }, (_, i) => i + 1).map(num => (
                            <SelectItem key={num} value={num.toString()}>
                              {num} {num > 1 ? t("create.bots") : t("create.bot")}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {botCount > maxPlayers - 1 && (
                        <p className="text-xs text-orange-600">
                          {t("create.botCountAdjusted").replace("{max}", (maxPlayers - 1).toString()).replace("{total}", maxPlayers.toString())}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="createBotDifficulty">{t("create.botDifficulty")}</Label>
                      <Select 
                        value={botDifficulty} 
                        onValueChange={(value: MenuDifficulty) => {
                          setBotDifficulty(value);
                          setBotDifficultyOpen(false);
                        }}
                        open={botDifficultyOpen}
                        onOpenChange={(open) => {
                          setBotDifficultyOpen(open);
                          if (open) {
                            setMaxPlayersOpen(false);
                            setBotCountOpen(false);
                          }
                        }}
                      >
                        <SelectTrigger id="createBotDifficulty" className={dialogSelectClass}>
                          <SelectValue placeholder={t("create.botDifficulty")} />
                        </SelectTrigger>
                        <SelectContent 
                          position="popper"
                          className="z-[100] auto-height bg-white"
                          sideOffset={5}
                        >
                          <SelectItem value="easy">{t("create.difficulty.easy")}</SelectItem>
                          <SelectItem value="medium">{t("create.difficulty.medium")}</SelectItem>
                          <SelectItem value="hard">{t("create.difficulty.hard")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}

                <Button 
                  className={cn(dialogCtaClass, fit(isLandscapeMenu, "hidden", ""))} 
                  onClick={handleCreate} 
                  isLoading={createRoom.isPending}
                >
                  {t("create.createRoom")} <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </div>
              )}
              {isLandscapeMenu && createStep === "form" && (
                <Button 
                  className={dialogCtaClass} 
                  onClick={handleCreate} 
                  isLoading={createRoom.isPending}
                >
                  {t("create.createRoom")} <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              )}
            </DialogContent>
          </Dialog>

          <HomeFeatures
            name={name}
            menuBtnClass={menuBtnClass}
            menuIconClass={menuIconClass}
            onNeedName={() => setShowNameHint(true)}
          />

          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary" size="lg" className={menuBtnClass} onClick={() => setGameMode("vs_bots")}>
                <Bot className={menuIconClass} /> {t("menu.playBots")}
              </Button>
            </DialogTrigger>
            <DialogContent className={dialogContentClass}>
              <DialogHeader className={dialogHeaderClass}>
                <DialogTitle className={cn("font-display text-indigo-900", fit(isLandscapeMenu, "text-lg", "text-2xl"))}>{t("bots.title")}</DialogTitle>
                <DialogDescription className={dialogDescClass}>{t("bots.description")}</DialogDescription>
              </DialogHeader>
              <div className={dialogBodyClass}>
                <div className="space-y-1.5">
                  <Label htmlFor="botName">{t("bots.yourName")}</Label>
                  <Input 
                    id="botName" 
                    placeholder={t("bots.namePlaceholder")} 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={dialogInputClass}
                  />
                </div>
                <div className={cn(fit(isLandscapeMenu, "grid grid-cols-2 gap-2", "contents"))}>
                  <div className="space-y-1.5">
                    <Label htmlFor="botCount">{t("bots.botCount")}</Label>
                    <Select 
                      value={botCount.toString()} 
                      onValueChange={(value) => {
                        setBotCount(Number.parseInt(value));
                        setBotCountOpen(false);
                      }}
                      open={botCountOpen}
                      onOpenChange={(open) => {
                        setBotCountOpen(open);
                        if (open) setBotDifficultyOpen(false);
                      }}
                    >
                      <SelectTrigger id="botCount" className={dialogSelectClass}>
                        <SelectValue placeholder={t("bots.botCount")} />
                      </SelectTrigger>
                      <SelectContent 
                        position="popper"
                        className="z-[100] auto-height bg-white"
                        sideOffset={5}
                      >
                        <SelectItem value="1">1 {t("bots.bot")}</SelectItem>
                        <SelectItem value="2">2 {t("bots.bots")}</SelectItem>
                        <SelectItem value="3">3 {t("bots.bots")}</SelectItem>
                        <SelectItem value="4">4 {t("bots.bots")}</SelectItem>
                        <SelectItem value="5">5 {t("bots.bots")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="botDifficulty">{t("bots.botDifficulty")}</Label>
                    <Select 
                      value={botDifficulty} 
                      onValueChange={(value: MenuDifficulty) => {
                        setBotDifficulty(value);
                        setBotDifficultyOpen(false);
                      }}
                      open={botDifficultyOpen}
                      onOpenChange={(open) => {
                        setBotDifficultyOpen(open);
                        if (open) setBotCountOpen(false);
                      }}
                    >
                      <SelectTrigger id="botDifficulty" className={dialogSelectClass}>
                        <SelectValue placeholder={t("bots.botDifficulty")} />
                      </SelectTrigger>
                      <SelectContent 
                        position="popper"
                        className="z-[100] auto-height bg-white"
                        sideOffset={5}
                      >
                        <SelectItem value="easy">{t("create.difficulty.easy")}</SelectItem>
                        <SelectItem value="medium">{t("create.difficulty.medium")}</SelectItem>
                        <SelectItem value="hard">{t("create.difficulty.hard")}</SelectItem>
                        <SelectItem value="professor">{t("create.difficulty.professor")}</SelectItem>
                        <SelectItem value="mirror">{t("create.difficulty.mirror")}</SelectItem>
                        <SelectItem value="tutorial">{t("create.difficulty.tutorial")}</SelectItem>
                      </SelectContent>
                    </Select>
                    {(botDifficulty === "medium" || botDifficulty === "hard") && (
                      <p className="text-xs text-gray-600" data-testid="roster-hint">
                        {t(`bots.rosterHint.${botDifficulty}`)}
                      </p>
                    )}
                    {christmasBot && (botDifficulty === "easy" || botDifficulty === "medium" || botDifficulty === "hard") && (
                      <p className="text-xs font-semibold text-red-700" data-testid="event-hint">
                        ⛄ {t("bots.eventHint")}
                      </p>
                    )}
                    {botDifficulty === "mirror" && (
                      <p className="text-xs text-gray-600" data-testid="mirror-hint">
                        {styleIsReady(loadStyleStats()) ? t("bots.mirrorReady") : t("bots.mirrorLearning")}
                      </p>
                    )}
                  </div>
                </div>
                {/* O tutorial tem partida própria: regras só nas partidas normais */}
                {botDifficulty !== "tutorial" && (
                  <RoomRulesPanel rules={botRules} onChange={setBotRules} tone="light" withTurnTime={false} compact={isLandscapeMenu} />
                )}
                {!isLandscapeMenu && (
                  <Button className={dialogCtaClass} onClick={handleCreate}>
                    {t("bots.startGame")} <ArrowRight className="ml-2 w-4 h-4" />
                  </Button>
                )}
              </div>
              {isLandscapeMenu && (
                <Button className={dialogCtaClass} onClick={handleCreate}>
                  {t("bots.startGame")} <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              )}
            </DialogContent>
          </Dialog>

          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary" size="lg" className={menuBtnClass}>
                <Users className={menuIconClass} /> {t("menu.joinRoom")}
              </Button>
            </DialogTrigger>
            <DialogContent className={dialogContentClass}>
              <DialogHeader className={dialogHeaderClass}>
                <DialogTitle className={cn("font-display text-indigo-900", fit(isLandscapeMenu, "text-lg", "text-2xl"))}>{t("join.title")}</DialogTitle>
                <DialogDescription className={dialogDescClass}>{t("join.description")}</DialogDescription>
              </DialogHeader>
              <div className={dialogBodyClass}>
                <div className={cn(fit(isLandscapeMenu, "grid grid-cols-2 gap-2", "space-y-4"))}>
                  <div className="space-y-1.5">
                    <Label htmlFor="joinName">{t("join.yourName")}</Label>
                    <Input 
                      id="joinName" 
                      placeholder={t("join.namePlaceholder")} 
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={dialogInputClass}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="roomCode">{t("join.roomCode")}</Label>
                    <Input 
                      id="roomCode" 
                      placeholder={t("join.roomCodePlaceholder")} 
                      maxLength={4}
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      className={cn(dialogInputClass, "font-mono tracking-widest uppercase")}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hostAddress">{t("join.hostAddress")}</Label>
                  <Input
                    id="hostAddress"
                    placeholder={t("join.hostAddressPlaceholder")}
                    value={hostAddress}
                    onChange={(e) => setHostAddress(e.target.value)}
                    className={cn(dialogInputClass, "font-mono")}
                  />
                  {!isLandscapeMenu && (
                    <p className="text-xs text-gray-500">{t("join.hostAddressHint")}</p>
                  )}
                </div>
                <Button 
                  className={cn(dialogCtaClass, fit(isLandscapeMenu, "hidden", ""))} 
                  onClick={handleJoin} 
                  isLoading={joinRoom.isPending}
                >
                  {t("join.joinRoom")} <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </div>
              {isLandscapeMenu && (
                <Button 
                  className={dialogCtaClass} 
                  onClick={handleJoin} 
                  isLoading={joinRoom.isPending}
                >
                  {t("join.joinRoom")} <ArrowRight className="ml-2 w-4 h-4" />
              <Button variant="ghost" className={cn("w-full text-indigo-800", fit(isLandscapeMenu, "h-8 text-xs", "-mt-2"))} onClick={handleWatch}>
                <Eye className="mr-2 h-4 w-4" /> {t("watch.button")}
              </Button>
                </Button>
              )}
            </DialogContent>
          </Dialog>

          {/* Em retrato ficam lado a lado para o menu caber sem rolagem */}
          <div className={cn(fit(isLandscapeMenu, "contents", "grid grid-cols-2 gap-3"))}>
            <DailyChallengeDialog
              compact={isLandscapeMenu}
              triggerClassName={pairBtnClass}
              iconClassName={pairIconClass}
            />
            <LeagueDialog
              compact={isLandscapeMenu}
              triggerClassName={pairBtnClass}
              iconClassName={pairIconClass}
            />
          </div>

          <BotAlbumButton triggerClassName={pairBtnClass} iconClassName={pairIconClass} />
          <RulesDialog compact={isLandscapeMenu} />
        </div>

        {!isLandscapeMenu && (
          <div className="mt-8 sm:mt-12 text-center text-sm text-gray-500">
            <p>{t("menu.copyright")}</p>
          </div>
        )}
      </motion.div>
      {isLandscapeMenu && (
        <p className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] text-gray-400 pointer-events-none [@media(max-height:339px)]:hidden">
          {t("menu.copyright")}
        </p>
      )}
      <p
        className="absolute bottom-1.5 left-2 text-[9px] leading-none text-stone-400/70 font-mono tracking-wide pointer-events-none select-none"
        aria-label={`versão ${APP_VERSION}`}
      >
        v{APP_VERSION}
      </p>
    </div>
  );
}
