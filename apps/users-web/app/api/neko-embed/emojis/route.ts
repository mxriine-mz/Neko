import { auth } from '@/auth';
import { getServerEmojis } from '@/lib/server-emojis';

/** Emojis de serveur pour /neko-embed. Lecture seule, réponse propre à la personne. */
export async function GET() {
  const session = await auth();
  const { status, body } = await getServerEmojis(session?.accessToken);
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
