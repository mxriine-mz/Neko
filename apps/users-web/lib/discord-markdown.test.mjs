import test from 'node:test';
import assert from 'node:assert/strict';
import { emojiImageUrl, parseBlocks, parseInline } from './discord-markdown.ts';

const t = (type, ...children) => ({ type, children });

test('styles simples', () => {
  assert.deepEqual(parseInline('**gras** et *ital* _ital_ __sou__ ~~non~~ ||chut||'), [
    t('strong', 'gras'),
    ' et ',
    t('em', 'ital'),
    ' ',
    t('em', 'ital'),
    ' ',
    t('u', 'sou'),
    ' ',
    t('s', 'non'),
    ' ',
    t('spoiler', 'chut'),
  ]);
});

test('styles imbriqués', () => {
  assert.deepEqual(parseInline('**a *b* c**'), [t('strong', 'a ', t('em', 'b'), ' c')]);
  assert.deepEqual(parseInline('***x***'), [t('strong', t('em', 'x'))]);
});

test('ce qui n’est pas du Markdown reste tel quel', () => {
  for (const s of ['snake_case_name', '2 * 3 * 4', '**ouvert', '****', 'a_b', '<b>x</b>', '[x](', '<:incomplet']) {
    assert.deepEqual(parseInline(s), [s], s);
  }
});

test('échappement et code : le contenu n’est pas interprété', () => {
  assert.deepEqual(parseInline('\\*non\\*'), ['*non*']);
  assert.deepEqual(parseInline('`**x**`'), [{ type: 'code', value: '**x**' }]);
});

test('liens : http(s) seulement', () => {
  assert.deepEqual(parseInline('[ici](https://example.com/a)'), [
    { type: 'link', href: 'https://example.com/a', children: ['ici'] },
  ]);
  assert.deepEqual(parseInline('va sur https://example.com/a.'), [
    'va sur ',
    { type: 'link', href: 'https://example.com/a', children: ['https://example.com/a'] },
    '.',
  ]);
  for (const s of ['[x](javascript:alert(1))', '[x](data:text/html,y)', '[x](//example.com)', '[x](JAVASCRIPT:alert`1`']) {
    assert.doesNotMatch(JSON.stringify(parseInline(s)), /"link"/, s);
  }
});

test('image d’un emoji de serveur : seulement pour un identifiant en chiffres', () => {
  assert.equal(emojiImageUrl('123', false), 'https://cdn.discordapp.com/emojis/123.webp?size=48');
  assert.equal(emojiImageUrl('123', true), 'https://cdn.discordapp.com/emojis/123.webp?size=48&animated=true');
  for (const bad of ['', '12a', '../1', '1/2', '1?x', '1\n', '٣', '1'.repeat(21)]) {
    assert.equal(emojiImageUrl(bad, false), null, bad);
  }
  for (const s of ['<:x:../1>', '<:x:12a>', '<:x:javascript>', '<:a b:1>']) {
    assert.doesNotMatch(JSON.stringify(parseInline(s)), /"emoji"/, s);
  }
});

test('emojis de serveur, mentions et dates deviennent des nœuds', () => {
  assert.deepEqual(parseInline('<:chat:123> <a:vif:456>'), [
    { type: 'emoji', name: 'chat', id: '123', animated: false },
    ' ',
    { type: 'emoji', name: 'vif', id: '456', animated: true },
  ]);
  assert.deepEqual(parseInline('<@1> <@&2> <#3> @everyone'), [
    { type: 'mention', kind: 'user' },
    ' ',
    { type: 'mention', kind: 'role' },
    ' ',
    { type: 'mention', kind: 'channel' },
    ' ',
    { type: 'mention', kind: 'everyone' },
  ]);
  assert.deepEqual(parseInline('<t:1700000000:R>'), [{ type: 'time', seconds: 1700000000, style: 'R' }]);
});

test('blocs : titres, petit texte, citation, listes, code', () => {
  assert.deepEqual(parseBlocks('# Un\n### Trois\n-# petit\nsuite\nfin'), [
    { type: 'heading', level: 1, children: ['Un'] },
    { type: 'heading', level: 3, children: ['Trois'] },
    { type: 'small', children: ['petit'] },
    { type: 'text', children: ['suite\nfin'] },
  ]);
  assert.deepEqual(parseBlocks('> a\n> **b**\nc'), [
    { type: 'quote', blocks: [{ type: 'text', children: ['a\n', t('strong', 'b')] }] },
    { type: 'text', children: ['c'] },
  ]);
  assert.deepEqual(parseBlocks('x\n>>> a\nb'), [
    { type: 'text', children: ['x'] },
    { type: 'quote', blocks: [{ type: 'text', children: ['a\nb'] }] },
  ]);
  assert.deepEqual(parseBlocks('- a\n  - b\n2. c'), [
    { type: 'item', depth: 0, marker: '•', children: ['a'] },
    { type: 'item', depth: 1, marker: '•', children: ['b'] },
    { type: 'item', depth: 0, marker: '2.', children: ['c'] },
  ]);
  assert.deepEqual(parseBlocks('avant\n```js\n# **x**\n```\naprès'), [
    { type: 'text', children: ['avant'] },
    { type: 'pre', value: '# **x**' },
    { type: 'text', children: ['après'] },
  ]);
});

test('les lignes vides au milieu du texte sont gardées', () => {
  assert.deepEqual(parseBlocks('a\n\nb'), [{ type: 'text', children: ['a\n\nb'] }]);
});

test('un style peut courir sur deux lignes', () => {
  assert.deepEqual(parseBlocks('**a\nb**'), [{ type: 'text', children: [t('strong', 'a\nb')] }]);
});

test('un texte hostile est rendu vite et sans dépasser la pile', () => {
  const start = performance.now();
  for (const s of ['*', '_', '[', '**_', '||~~', '`', '> ', '>>> ', '<', '\\', '[a](']) {
    parseBlocks(s.repeat(50000));
  }
  assert.ok(performance.now() - start < 2000);
});
