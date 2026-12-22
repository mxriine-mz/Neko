import type { ServerEmojis, ServerEmojisError } from '@/lib/server-emojis';

export type ServerEmojisResult = ServerEmojis | { error: ServerEmojisError };

const ERRORS: ServerEmojisError[] = ['session', 'noServer', 'noBot', 'unavailable', 'discord'];

async function request(): Promise<ServerEmojisResult> {
  try {
    const res = await fetch('/api/neko-embed/emojis', { signal: AbortSignal.timeout(15_000) });
    const body = await res.json();
    if (res.ok && Array.isArray(body.servers)) return body;
    return { error: ERRORS.includes(body.error) ? body.error : 'discord' };
  } catch {
    return { error: 'discord' };
  }
}

// Une seule demande pour toutes les grilles de la page ; un échec se retente.
let pending: Promise<ServerEmojisResult> | null = null;

export function loadServerEmojis(): Promise<ServerEmojisResult> {
  pending ??= request().then((result) => {
    if ('error' in result) pending = null;
    return result;
  });
  return pending;
}
