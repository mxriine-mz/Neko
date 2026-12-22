/**
 * Préchargé dans le serveur testé (`node --import`) : tout appel à Discord part
 * vers le faux Discord des tests, tout autre appel sortant est refusé.
 */
const real = globalThis.fetch;
const fake = process.env.FAKE_DISCORD_URL;

globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.hostname === '127.0.0.1') return real(input, init);
  if (url.origin !== 'https://discord.com') throw new Error(`Appel sortant interdit : ${url.origin}`);
  const target = new URL(url.pathname + url.search, fake);
  return input instanceof Request ? real(new Request(target, input), init) : real(target, init);
};
