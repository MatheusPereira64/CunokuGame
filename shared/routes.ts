import { REPORT_REASONS } from "./reportReasons";
import { z } from 'zod';
import { rooms } from './schema';
import { RANK_TIERS } from './rank';
import { DIVISIONS } from './competition';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

const dailyRankingRowSchema = z.object({
  rank: z.number(),
  name: z.string(),
  score: z.number(),
  won: z.boolean(),
  isMe: z.boolean(),
});

const leagueRowSchema = z.object({
  rank: z.number(),
  name: z.string(),
  points: z.number(),
  wins: z.number(),
  games: z.number(),
  tier: z.enum(RANK_TIERS),
  isMe: z.boolean(),
  /** Divisão da liga e se a posição está na zona de subida ou de queda */
  division: z.enum(DIVISIONS).optional(),
  zone: z.enum(["promote", "demote"]).nullable().optional(),
});

export const api = {
  rooms: {
    create: {
      method: 'POST' as const,
      path: '/api/rooms',
      input: z.object({
        playerName: z.string().min(1),
        gameMode: z.enum(['multiplayer', 'vs_bots']).optional().default('multiplayer'),
        botDifficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
        maxPlayers: z.number().min(2).max(6).optional().default(4),
        botCount: z.number().min(0).max(5).optional().default(0),
      }),
      responses: {
        201: z.object({ code: z.string(), playerId: z.string() }),
        400: errorSchemas.validation,
      },
    },
    join: {
      method: 'POST' as const,
      path: '/api/rooms/join',
      input: z.object({
        code: z.string().length(4),
        playerName: z.string().min(1),
      }),
      responses: {
        200: z.object({ code: z.string(), playerId: z.string(), room: z.custom<typeof rooms.$inferSelect>() }),
        404: errorSchemas.notFound,
      },
    },
    list: {
      method: 'GET' as const,
      path: '/api/rooms',
      responses: {
        200: z.array(z.custom<typeof rooms.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/rooms/:code',
      responses: {
        200: z.custom<typeof rooms.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
  },
  daily: {
    status: {
      method: 'GET' as const,
      path: '/api/daily',
      responses: {
        200: z.object({
          day: z.string(),
          resetsAt: z.string(),
          inProgress: z.boolean(),
          result: z.object({
            rank: z.number(),
            score: z.number(),
            won: z.boolean(),
            points: z.number(),
          }).nullable(),
          streak: z.object({ current: z.number(), best: z.number() }),
          total: z.number(),
          top: z.array(dailyRankingRowSchema),
        }),
      },
    },
    start: {
      method: 'POST' as const,
      path: '/api/daily/start',
      responses: {
        200: z.object({
          alreadyPlayed: z.boolean(),
          code: z.string().nullable(),
          playerId: z.string().nullable(),
        }),
      },
    },
  },
  metrics: {
    /** Partida terminada: só contadores anônimos */
    match: { method: 'POST' as const, path: '/api/rank/metrics/match' },
    summary: { method: 'GET' as const, path: '/api/rank/metrics/summary' },
    /** Passos anônimos de uso (primeira vez, voltou, começou e terminou partida) */
    usage: { method: 'POST' as const, path: '/api/rank/metrics/usage' },
  },
  push: {
    /** Chave pública do Web Push e se o Android (FCM) está ligado */
    config: { method: 'GET' as const, path: '/api/rank/push/config' },
    subscribe: { method: 'POST' as const, path: '/api/rank/push/subscribe' },
    unsubscribe: { method: 'POST' as const, path: '/api/rank/push/unsubscribe' },
  },
  friends: {
    /** Amigos, pedidos recebidos e enviados */
    list: { method: 'GET' as const, path: '/api/rank/friends' },
    add: { method: 'POST' as const, path: '/api/rank/friends/add' },
    remove: { method: 'POST' as const, path: '/api/rank/friends/remove' },
    invite: { method: 'POST' as const, path: '/api/rank/friends/invite' },
    /** Liga da semana só entre você e seus amigos */
    week: { method: 'GET' as const, path: '/api/rank/friends/week' },
    /** App aberto (e sala de espera): devolve convites recebidos */
    presence: { method: 'POST' as const, path: '/api/rank/presence' },
  },
  admin: {
    /** Se a conta logada é admin (e o ID dela, para cadastrar) */
    check: { method: 'GET' as const, path: '/api/rank/admin/check' },
    overview: { method: 'GET' as const, path: '/api/rank/admin/overview' },
    /** ?q=busca&sort=new|games|seen */
    accounts: { method: 'GET' as const, path: '/api/rank/admin/accounts' },
    rooms: { method: 'GET' as const, path: '/api/rank/admin/rooms' },
  },
  /** Denunciar e bloquear jogadores; a fila de denúncias só abre para administradores */
  moderation: {
    report: {
      method: 'POST' as const,
      path: '/api/rank/moderation/report',
      input: z.object({
        nickname: z.string().min(1).max(40).optional(),
        club: z.string().min(1).max(60).optional(),
        reason: z.enum(REPORT_REASONS).default("name"),
      }),
    },
    blocked: { method: 'GET' as const, path: '/api/rank/moderation/blocked' },
    block: { method: 'POST' as const, path: '/api/rank/moderation/block', input: z.object({ nickname: z.string().min(1).max(40) }) },
    unblock: { method: 'POST' as const, path: '/api/rank/moderation/unblock', input: z.object({ blockId: z.number().int() }) },
    reports: { method: 'GET' as const, path: '/api/rank/moderation/reports' },
    decide: {
      method: 'POST' as const,
      path: '/api/rank/moderation/decide',
      input: z.object({
        action: z.enum(["dismiss", "reset_name", "suspend", "unsuspend"]),
        kind: z.enum(["account", "guest", "club"]),
        targetKey: z.string().min(1).max(80),
      }),
    },
  },
  clubs: {
    /** Seu clube, membros e pontos da semana */
    mine: { method: 'GET' as const, path: '/api/rank/club' },
    create: { method: 'POST' as const, path: '/api/rank/club/create' },
    join: { method: 'POST' as const, path: '/api/rank/club/join' },
    leave: { method: 'POST' as const, path: '/api/rank/club/leave' },
    /** Só o dono: tira um membro */
    kick: { method: 'POST' as const, path: '/api/rank/club/kick' },
    /** Ranking de clubes da semana */
    week: { method: 'GET' as const, path: '/api/rank/club/week' },
  },
  profile: {
    view: {
      method: 'GET' as const,
      /** /api/rank/profile/:nickname (sob /api/rank, como as outras rotas de conta) */
      path: '/api/rank/profile/',
    },
  },
  league: {
    standings: {
      method: 'GET' as const,
      path: '/api/league',
      responses: {
        200: z.object({
          week: z.string(),
          resetsAt: z.string(),
          totalPlayers: z.number(),
          top: z.array(leagueRowSchema),
          me: leagueRowSchema.nullable(),
          myDivision: z.enum(DIVISIONS).optional(),
          divisions: z
            .array(
              z.object({
                id: z.enum(DIVISIONS),
                totalPlayers: z.number(),
                promote: z.number(),
                demote: z.number(),
                top: z.array(leagueRowSchema),
              }),
            )
            .optional(),
          lastWeek: z.object({
            week: z.string(),
            podium: z.array(leagueRowSchema),
          }),
        }),
      },
    },
  },
  matchmaking: {
    enqueue: {
      method: 'POST' as const,
      path: '/api/matchmaking',
      input: z.object({
        playerName: z.string().min(1).max(24),
      }),
      responses: {
        200: z.object({
          status: z.enum(["waiting", "filling", "countdown", "matched"]),
          ticketId: z.string(),
          playerId: z.string(),
          code: z.string().optional(),
          hostId: z.string().optional(),
          position: z.number().optional(),
          players: z.number().optional(),
          secondsLeft: z.number().optional(),
        }),
      },
    },
  },
  lan: {
    info: {
      method: 'GET' as const,
      path: '/api/lan-info',
      responses: {
        200: z.object({
          port: z.number(),
          addresses: z.array(z.string()),
          joinBaseUrls: z.array(z.string()),
        }),
      },
    },
  },
  /** Excluir a conta e trocar a senha esquecida */
  account: {
    /** Diz se o servidor envia e-mail: sem isso o jogo não mostra "Esqueci a senha" */
    options: { method: 'GET' as const, path: '/api/rank/account/options' },
    /** Com sessão: senha (ou o @usuário, em conta antiga). Sem sessão: e-mail e senha */
    remove: {
      method: 'POST' as const,
      path: '/api/rank/account/delete',
      input: z.object({
        email: z.string().max(254).optional(),
        password: z.string().max(128).optional(),
        nickname: z.string().max(32).optional(),
      }),
    },
    forgot: {
      method: 'POST' as const,
      path: '/api/rank/account/forgot',
      input: z.object({
        email: z.string().max(254),
        language: z.enum(["pt", "es", "en"]).default("pt"),
      }),
    },
    reset: {
      method: 'POST' as const,
      path: '/api/rank/account/reset',
      input: z.object({
        email: z.string().max(254),
        code: z.string().max(12),
        password: z.string().max(128),
      }),
    },
  },
  rank: {
    register: {
      method: 'POST' as const,
      path: '/api/rank/register',
      input: z.object({
        email: z.string().max(254),
        password: z.string().max(128),
        displayName: z.string().max(24).optional(),
        iconId: z.string().max(32).optional(),
        accent: z.string().max(32).optional(),
      }),
    },
    login: {
      method: 'POST' as const,
      path: '/api/rank/login',
      input: z.object({
        email: z.string().max(254),
        password: z.string().max(128),
      }),
    },
    me: {
      method: 'GET' as const,
      path: '/api/rank/me',
    },
    profile: {
      method: 'PATCH' as const,
      path: '/api/rank/me',
      input: z.object({
        nickname: z.string().max(32).optional(),
        displayName: z.string().max(24).optional(),
        iconId: z.string().max(32).optional(),
        accent: z.string().max(32).optional(),
        frameId: z.string().max(32).optional(),
        titleId: z.string().max(32).optional(),
        bannerId: z.string().max(32).optional(),
      }),
    },
    /** Conta antiga (apelido + PIN), ainda logada: passa a entrar por e-mail e senha. */
    linkEmail: {
      method: 'POST' as const,
      path: '/api/rank/me/email',
      input: z.object({
        email: z.string().max(254),
        password: z.string().max(128),
      }),
    },
    matchResult: {
      method: 'POST' as const,
      path: '/api/rank/match-result',
      input: z.object({
        won: z.boolean(),
        finalScore: z.number(),
        mode: z.enum(["pvp", "bots", "offline"]).default("pvp"),
        botDifficulty: z.enum(["easy", "medium", "hard"]).optional(),
      }),
    },
    leaderboard: {
      method: 'GET' as const,
      path: '/api/rank/leaderboard',
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
