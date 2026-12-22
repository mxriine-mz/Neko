import test from 'node:test';
import assert from 'node:assert/strict';
import { ttlCache } from './ttl-cache.ts';

test('garde la valeur jusqu’à l’échéance, jamais après', async () => {
  let now = 0;
  let count = 0;
  const get = ttlCache(async (key) => `${key}${++count}`, 1000, () => now);
  assert.equal(await get('a'), 'a1');
  now = 999;
  assert.equal(await get('a'), 'a1');
  now = 1000;
  assert.equal(await get('a'), 'a2');
});

test('sépare les clés et partage un appel en cours', async () => {
  let count = 0;
  const get = ttlCache(async (key) => `${key}${++count}`, 1000, () => 0);
  assert.deepEqual(await Promise.all([get('a'), get('a'), get('b')]), ['a1', 'a1', 'b2']);
});

test('ne garde pas un échec', async () => {
  let fail = true;
  const get = ttlCache(
    async () => {
      if (fail) throw new Error('panne');
      return 'ok';
    },
    1000,
    () => 0,
  );
  await assert.rejects(get('a'), /panne/);
  fail = false;
  assert.equal(await get('a'), 'ok');
});
