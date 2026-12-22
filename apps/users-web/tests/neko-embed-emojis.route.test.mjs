/**
 * Route /api/neko-embed/emojis jouée sur le vrai serveur Next, face à un faux
 * Discord local. Demande un build : `npm run build && npm run test:route`.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { encode } from 'next-auth/jwt';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SECRET = 'secret-de-test';
const COOKIE = 'authjs.session-token';
// Un jeton neuf par lancement : le cache disque de Next ne sert rien d'ancien.
const RUN = randomUUID();
const BOT = `bot-${RUN}`;
const BOT_DOWN = `bot-panne-${RUN}`;

const guild = (id, name, over = {}) => ({ id, name, icon: null, owner: false, permissions: '0', ...over });
const ADMIN = { permissions: '8' };
const USERS = {
  admin: [
    guild('1', 'Beta', ADMIN),
    guild('2', 'Alpha', { owner: true }),
    guild('3', 'Simple membre'),
    guild('4', 'Sans le bot', ADMIN),
    guild('5', 'Sans emoji', ADMIN),
  ],
  membre: [guild('1', 'Beta'), guild('2', 'Alpha')],
  sansbot: [guild('4', 'Sans le bot', ADMIN)],
  partiel: [guild('1', 'Beta', ADMIN), guild('6', 'En panne', ADMIN)],
  toutcasse: [guild('6', 'En panne', ADMIN)],
};
const BOT_GUILDS = ['1', '2', '3', '5', '6'];
const EMOJIS = {
  1: [
    { id: '111', name: 'fixe', animated: false, available: true, user: { id: '99', username: 'auteur' }, roles: [] },
    { id: '112', name: 'bouge', animated: true, available: true },
    { id: '113', name: 'perdu', animated: false, available: false },
    { id: '../x', name: 'pirate', animated: false, available: true },
  ],
  2: [{ id: '221', name: 'alpha', animated: false, available: true }],
  3: [{ id: '331', name: 'interdit', animated: false, available: true }],
  5: [],
};

const calls = [];
const discord = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  calls.push({ method: req.method, path: url.pathname, token });
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === '/api/v10/users/@me/guilds' && scheme === 'Bearer') {
    const user = token.split('-')[0];
    if (user === 'expire') return send(401, { message: '401: Unauthorized' });
    if (user === 'panne') return send(500, {});
    return send(200, USERS[user]);
  }
  if (scheme !== 'Bot' || token !== BOT) return send(500, { message: `jeton ${token}` });
  if (url.pathname === '/api/v10/users/@me/guilds') {
    // Deux pages, pour vérifier que la liste est lue en entier.
    const after = url.searchParams.get('after');
    const filler = Array.from({ length: 200 }, (_, i) => guild(String(1000 + i), 'x'));
    return send(200, after ? BOT_GUILDS.map((id) => guild(id, 'x')) : filler);
  }
  const id = /^\/api\/v10\/guilds\/(\d+)\/emojis$/.exec(url.pathname)?.[1];
  return EMOJIS[id] ? send(200, EMOJIS[id]) : send(500, {});
});

const servers = [];
async function startSite(env) {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  const child = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
    {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'production',
        NODE_OPTIONS: '--import ./tests/redirect-discord.mjs',
        FAKE_DISCORD_URL: `http://127.0.0.1:${discord.address().port}`,
        AUTH_SECRET: SECRET,
        DISCORD_CLIENT_ID: 'client',
        DISCORD_CLIENT_SECRET: 'secret-client',
        // Vide plutôt qu'absent : l'emporte sur un éventuel .env local.
        DISCORD_BOT_TOKEN: '',
        ...env,
      },
    },
  );
  servers.push(child);
  let log = '';
  await new Promise((resolve, reject) => {
    const read = (chunk) => {
      log += chunk;
      if (log.includes('Ready')) resolve();
    };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', () => reject(new Error(log)));
  });
  return `http://127.0.0.1:${port}`;
}

let site;
let siteDown;
let siteNoBot;
before(async () => {
  discord.listen(0, '127.0.0.1');
  await once(discord, 'listening');
  [site, siteDown, siteNoBot] = await Promise.all([
    startSite({ DISCORD_BOT_TOKEN: BOT }),
    startSite({ DISCORD_BOT_TOKEN: BOT_DOWN }),
    startSite({}),
  ]);
});

const seen = [];
async function get(base, user, path = '/api/neko-embed/emojis') {
  const headers = {};
  if (user) {
    const token = { name: 'Test', accessToken: `${user}-${RUN}` };
    headers.cookie = `${COOKIE}=${await encode({ token, secret: SECRET, salt: COOKIE })}`;
  }
  const res = await fetch(base + path, { headers, redirect: 'manual' });
  const text = await res.text();
  seen.push(JSON.stringify([...res.headers]) + text);
  return { status: res.status, headers: res.headers, text, json: () => JSON.parse(text) };
}

after(() => {
  servers.forEach((s) => s.kill());
  discord.close();
  discord.closeAllConnections();
});

test('les emojis des serveurs administrés où le bot est présent, rangés par serveur', async () => {
  const res = await get(site, 'admin');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json(), {
    servers: [
      { name: 'Alpha', emojis: [{ id: '221', name: 'alpha', animated: false }] },
      {
        name: 'Beta',
        emojis: [
          { id: '111', name: 'fixe', animated: false },
          { id: '112', name: 'bouge', animated: true },
        ],
      },
    ],
    incomplete: false,
  });
});

test('la réponse n’entre dans aucun cache partagé', async () => {
  const res = await get(site, 'admin');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
});

test('un second appel rapproché ne redemande rien à Discord', async () => {
  await get(site, 'admin');
  const before = calls.length;
  assert.equal((await get(site, 'admin')).status, 200);
  assert.equal(calls.length, before);
});

test('refus sans session ou avec une session falsifiée, sans appeler Discord', async () => {
  const before = calls.length;
  const none = await get(site, null);
  assert.equal(none.status, 401);
  assert.deepEqual(none.json(), { error: 'session' });

  const forged = await encode({ token: { accessToken: `admin-${RUN}` }, secret: 'autre', salt: COOKIE });
  const res = await fetch(`${site}/api/neko-embed/emojis`, { headers: { cookie: `${COOKIE}=${forged}` } });
  assert.equal(res.status, 401);
  assert.equal(calls.length, before);
});

test('session dont l’accès Discord a expiré : il faut se reconnecter', async () => {
  const res = await get(site, 'expire');
  assert.equal(res.status, 401);
  assert.deepEqual(res.json(), { error: 'session' });
});

test('refus à un simple membre, sans demander les emojis', async () => {
  const before = calls.length;
  const res = await get(site, 'membre');
  assert.equal(res.status, 403);
  assert.deepEqual(res.json(), { error: 'noServer' });
  assert.deepEqual(calls.slice(before).filter((c) => c.path.includes('emojis')), []);
});

test('bot absent des serveurs administrés', async () => {
  const res = await get(site, 'sansbot');
  assert.equal(res.status, 404);
  assert.deepEqual(res.json(), { error: 'noBot' });
});

test('site sans jeton de bot', async () => {
  const res = await get(siteNoBot, 'admin');
  assert.equal(res.status, 503);
  assert.deepEqual(res.json(), { error: 'unavailable' });
});

test('panne de Discord : côté compte, côté bot, sur tous les serveurs', async () => {
  for (const [base, user] of [[site, 'panne'], [siteDown, 'admin'], [site, 'toutcasse']]) {
    const res = await get(base, user);
    assert.equal(res.status, 502, user);
    assert.deepEqual(res.json(), { error: 'discord' }, user);
  }
});

test('un serveur en panne n’empêche pas les autres', async () => {
  const res = await get(site, 'partiel');
  assert.equal(res.status, 200);
  assert.equal(res.json().incomplete, true);
  assert.deepEqual(res.json().servers.map((s) => s.name), ['Beta']);
});

test('la connexion ramène sur la page', async () => {
  const res = await get(site, null, '/api/auth/signin?callbackUrl=%2Ffr%2Fneko-embed');
  assert.equal(res.status, 200);
  assert.match(decodeURIComponent(res.headers.get('set-cookie')), /authjs\.callback-url=\S*\/fr\/neko-embed/);
});

test('la route n’accepte que la lecture', async () => {
  const res = await fetch(`${site}/api/neko-embed/emojis`, { method: 'POST' });
  assert.equal(res.status, 405);
});

test('aucun jeton ne sort, et rien n’est écrit sur Discord', async () => {
  const page = await get(site, 'admin', '/fr/neko-embed');
  assert.equal(page.status, 200);
  assert.ok(seen.length > 10);
  assert.ok(calls.some((c) => c.token === BOT));
  for (const text of seen) assert.doesNotMatch(text, new RegExp(RUN));
  assert.deepEqual(calls.filter((c) => c.method !== 'GET'), []);
});
