import { Capacitor } from "@capacitor/core";
import type { GameState, Player } from "@shared/schema";
import { TEAM_LABELS, teamOf, teamsActive } from "@shared/teams";

type T = (key: string, vars?: Record<string, string>) => string;

export interface ResultRow {
  name: string;
  score: number;
  place: number;
  placeLabel: string;
  isMe: boolean;
  isWinner: boolean;
  team: string | null;
}

export interface ResultCard {
  headline: string;
  mode: string;
  rows: ResultRow[];
  footer: string;
}

/** O que vai na imagem: só dados públicos do fim da partida (nomes e pontos). */
export function resultCardModel(input: {
  players: Pick<Player, "id" | "name" | "score">[];
  winnerId: string;
  localPlayerId?: string;
  isOffline: boolean;
  dailyDay?: string;
  state?: Pick<GameState, "rules" | "players" | "winningTeam" | "tournament">;
  t: T;
  host: string;
}): ResultCard {
  const { players, winnerId, localPlayerId, isOffline, dailyDay, state, t, host } = input;
  const sorted = [...players].sort((a, b) => a.score - b.score);
  const teams = state && teamsActive(state);
  const winningTeam = state?.winningTeam ?? null;
  const won = (id: string) =>
    winningTeam != null && state ? teamOf(state, id) === winningTeam : id === winnerId;

  const rows = sorted.map((p, i) => {
    // Empate divide a posição: 1º, 1º, 3º
    const place = sorted.findIndex((q) => q.score === p.score) + 1;
    const team = teams && state ? teamOf(state, p.id) : null;
    return {
      name: p.name,
      score: p.score,
      place: i === 0 ? 1 : place,
      placeLabel: t("share.place", { n: String(i === 0 ? 1 : place) }),
      isMe: p.id === localPlayerId,
      isWinner: won(p.id),
      team: team == null ? null : t("teams.row", { team: TEAM_LABELS[team] }),
    };
  });

  const headline =
    winningTeam != null
      ? t("teams.won", { team: TEAM_LABELS[winningTeam] })
      : winnerId === localPlayerId
        ? t("share.youWon")
        : t("game.winnerIs", { player: players.find((p) => p.id === winnerId)?.name ?? "" });

  const mode = dailyDay
    ? t("share.modeDaily", { day: dailyDay })
    : state?.tournament
      ? t("share.modeTournament")
      : teams
        ? t("share.modeTeams")
        : isOffline
          ? t("share.modeBots")
          : t("share.modeOnline");

  return { headline, mode, rows: rows.slice(0, 6), footer: t("share.footer", { host }) };
}

const W = 1080;
const H = 1350;
const GOLD = "#f5c542";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Corta o nome com reticências para caber na largura. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s}…`;
}

/** Desenha o cartão do resultado (1080×1350, bom para stories e feed) e devolve o PNG. */
export async function drawResultCard(card: ResultCard): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  const display = "'Noto Serif JP', serif";
  const body = "'Zen Maru Gothic', system-ui, sans-serif";

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#1e1b4b");
  bg.addColorStop(1, "#0f172a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Moldura dourada e o 九 de marca d'água, como o verso das cartas
  ctx.strokeStyle = "rgba(245,197,66,0.55)";
  ctx.lineWidth = 6;
  roundRect(ctx, 36, 36, W - 72, H - 72, 40);
  ctx.stroke();
  ctx.fillStyle = "rgba(245,197,66,0.06)";
  ctx.font = `700 620px ${display}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("九", W / 2, H / 2 + 40);

  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = GOLD;
  ctx.font = `700 64px ${display}`;
  ctx.fillText("CUNOKU", W / 2, 170);

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 72px ${display}`;
  ctx.fillText(fit(ctx, card.headline, W - 160), W / 2, 300);

  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `500 36px ${body}`;
  ctx.fillText(fit(ctx, card.mode, W - 160), W / 2, 360);

  const rowH = 118;
  // A lista fica no meio do espaço entre o título e o rodapé
  const listH = card.rows.length * rowH + Math.max(0, card.rows.length - 1) * 18;
  const top = 400 + Math.max(0, (750 - listH) / 2);
  card.rows.forEach((row, i) => {
    const y = top + i * (rowH + 18);
    ctx.fillStyle = row.isMe ? "rgba(245,197,66,0.18)" : "rgba(255,255,255,0.07)";
    roundRect(ctx, 110, y, W - 220, rowH, 28);
    ctx.fill();
    if (row.isMe) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    const mid = y + rowH / 2;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillStyle = row.isWinner ? GOLD : "rgba(255,255,255,0.65)";
    ctx.font = `700 44px ${display}`;
    ctx.fillText(row.placeLabel, 185, mid);

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 44px ${body}`;
    const nameMax = row.team ? 470 : 600;
    ctx.fillText(fit(ctx, row.name, nameMax), 250, row.team ? mid - 16 : mid);
    if (row.team) {
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.font = `500 28px ${body}`;
      ctx.fillText(row.team, 250, mid + 28);
    }

    ctx.textAlign = "right";
    ctx.fillStyle = row.isWinner ? GOLD : "#ffffff";
    ctx.font = `700 56px ${display}`;
    ctx.fillText(String(row.score), W - 150, mid);
  });

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.font = `500 32px ${body}`;
  ctx.fillText(fit(ctx, card.footer, W - 160), W / 2, H - 110);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png falhou"))), "image/png"),
  );
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const FILE_NAME = "cunoku-resultado.png";

/**
 * Compartilha a imagem: no app pela folha nativa do sistema; no navegador pela Web Share
 * (celular) ou baixando o arquivo (computador). "cancelled" quando a pessoa fecha a janela.
 */
export async function shareResultImage(blob: Blob, text: string): Promise<"shared" | "downloaded" | "cancelled"> {
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
    // A pasta images/ do cache é a que o FileProvider do Android libera para outros apps
    const { uri } = await Filesystem.writeFile({
      path: `images/${FILE_NAME}`,
      data: await toBase64(blob),
      directory: Directory.Cache,
      recursive: true,
    });
    try {
      await Share.share({ title: "Cunoku", text, files: [uri] });
      return "shared";
    } catch {
      return "cancelled";
    }
  }

  const file = new File([blob], FILE_NAME, { type: "image/png" });
  if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = FILE_NAME;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
