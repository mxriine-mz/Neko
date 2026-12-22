import {
  DiscordError,
  canManageGuild,
  fetchBotGuildIds,
  fetchGuildEmojis,
  fetchUserGuilds,
  hasBotToken,
  type DiscordEmoji,
} from '@/lib/discord';
import { ttlCache } from '@/lib/ttl-cache';

/** Emoji tel que la page le reçoit : rien d'autre ne sort. */
export type ServerEmoji = { id: string; name: string; animated: boolean };
export type ServerEmojis = {
  servers: { name: string; emojis: ServerEmoji[] }[];
  /** Au moins un serveur n'a pas répondu. */
  incomplete: boolean;
};
export type ServerEmojisError = 'session' | 'noServer' | 'noBot' | 'unavailable' | 'discord';

const STATUS: Record<ServerEmojisError, number> = {
  session: 401,
  noServer: 403,
  noBot: 404,
  unavailable: 503,
  discord: 502,
};

// Les droits sont revus par Discord toutes les 30 s au plus : pas de valeur périmée.
const userGuilds = ttlCache(fetchUserGuilds, 30_000);

/** Garde les emojis utilisables (un serveur qui perd ses boosts en désactive). */
function toServerEmojis(list: DiscordEmoji[]): ServerEmoji[] {
  return list
    .filter((e) => /^\d{1,20}$/.test(e.id ?? '') && /^\w{1,32}$/.test(e.name ?? '') && e.available !== false)
    .map((e) => ({ id: e.id!, name: e.name!, animated: e.animated === true }));
}

type Result = { status: number; body: ServerEmojis | { error: ServerEmojisError } };
const refuse = (error: ServerEmojisError): Result => ({ status: STATUS[error], body: { error } });

/**
 * Emojis des serveurs que la personne administre ET où le bot est présent.
 * L'accès est décidé par la réponse de Discord à son propre jeton OAuth.
 */
export async function getServerEmojis(accessToken: string | undefined): Promise<Result> {
  if (!accessToken) return refuse('session');
  if (!hasBotToken()) return refuse('unavailable');

  try {
    const managed = (await userGuilds(accessToken)).filter(canManageGuild);
    if (managed.length === 0) return refuse('noServer');

    const botGuilds = await fetchBotGuildIds();
    if (!botGuilds) return refuse('discord');
    const shared = managed.filter((g) => botGuilds.has(g.id));
    if (shared.length === 0) return refuse('noBot');

    const lists = await Promise.all(
      shared.map(async (g) => ({
        name: g.name,
        emojis: await fetchGuildEmojis(g.id).catch(() => null),
      })),
    );
    if (lists.every((l) => l.emojis === null)) return refuse('discord');

    return {
      status: 200,
      body: {
        servers: lists
          .map((l) => ({ name: l.name, emojis: toServerEmojis(l.emojis ?? []) }))
          .filter((l) => l.emojis.length > 0)
          .sort((a, b) => a.name.localeCompare(b.name)),
        incomplete: lists.some((l) => l.emojis === null),
      },
    };
  } catch (e) {
    // La session du site vit plus longtemps que l'accès donné par Discord.
    return refuse(e instanceof DiscordError && e.status === 401 ? 'session' : 'discord');
  }
}
