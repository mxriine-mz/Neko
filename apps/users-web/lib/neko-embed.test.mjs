import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkCard,
  insertAt,
  loadCards,
  moveItem,
  parseDiscordJson,
  safeImageUrl,
  toDiscordJson,
} from './neko-embed.ts';
import { popoverPlacement } from './popover.ts';
import { EMBED_TEMPLATES } from '../config/neko-embed.ts';

const EMPTY = {
  content: '',
  title: '',
  description: '',
  color: '',
  image: '',
  thumbnail: '',
  author: '',
  authorIcon: '',
  footer: '',
  footerIcon: '',
  timestamp: '',
  fields: [],
};
const card = (over = {}) => ({ ...EMPTY, ...over });
const cards = (bloque) => ({ bloque, fige: card(), question: card(), regle: card(), brief: card() });

const FULL = card({
  content: 'Ligne du **haut** 🔔',
  title: 'Titre',
  description: 'Un\nDeux',
  color: '#00ff0a',
  image: 'https://example.com/a.png',
  thumbnail: 'https://example.com/b.png',
  author: 'Neko',
  authorIcon: 'https://example.com/c.png',
  footer: 'Pied',
  footerIcon: 'https://example.com/d.png',
  timestamp: '2026-01-02T03:04:05.000Z',
  fields: [
    { name: 'A', value: '1', inline: true },
    { name: 'B', value: '2', inline: false },
  ],
});

test('modèles : quatre alertes et le brief, valides pour Discord, sans contenu privé', () => {
  assert.deepEqual(Object.keys(EMBED_TEMPLATES), ['bloque', 'fige', 'question', 'regle', 'brief']);
  for (const c of Object.values(EMBED_TEMPLATES)) {
    assert.ok(c.title || c.description);
    assert.deepEqual(checkCard(c).problems, []);
  }
  assert.doesNotMatch(JSON.stringify(EMBED_TEMPLATES), /\d{15,}|<a?:\w+:|https?:|@/);
});

test('export : forme embed de Discord, une clé stable par alerte', () => {
  const out = JSON.parse(toDiscordJson(cards(FULL)));
  assert.deepEqual(Object.keys(out), ['bloque', 'fige', 'question', 'regle', 'brief']);
  assert.deepEqual(out.bloque, {
    content: 'Ligne du **haut** 🔔',
    embeds: [
      {
        title: 'Titre',
        description: 'Un\nDeux',
        color: 65290,
        fields: [
          { name: 'A', value: '1', inline: true },
          { name: 'B', value: '2', inline: false },
        ],
        author: { name: 'Neko', icon_url: 'https://example.com/c.png' },
        footer: { text: 'Pied', icon_url: 'https://example.com/d.png' },
        image: { url: 'https://example.com/a.png' },
        thumbnail: { url: 'https://example.com/b.png' },
        timestamp: '2026-01-02T03:04:05.000Z',
      },
    ],
  });
});

test('modèle du brief : la forme attendue par l’envoi du matin', () => {
  assert.deepEqual(JSON.parse(toDiscordJson(EMBED_TEMPLATES)).brief, {
    content: '☀️ **Brief du matin** ・ mardi 5 janvier',
    embeds: [
      {
        description: '**Journée** : école, puis soirée libre.',
        color: 16777215,
        fields: [
          { name: 'Agenda', value: '09:00 Cours de réseau\n18:30 Sport', inline: false },
          { name: 'À traiter', value: '2 mails à répondre\nRapport à rendre vendredi', inline: false },
          { name: 'En attente de toi', value: 'Valider le devis\nRépondre à une question', inline: false },
          { name: 'Rappel', value: 'Rien aujourd’hui', inline: false },
        ],
        footer: { text: 'Neko' },
        timestamp: '2027-01-05T06:15:00.000Z',
      },
    ],
  });
});

test('import : un JSON de quatre alertes laisse le brief de côté, un de cinq le rouvre', () => {
  const five = JSON.parse(toDiscordJson(EMBED_TEMPLATES));
  const { brief, ...four } = five;
  assert.ok(brief);
  const old = parseDiscordJson(JSON.stringify(four));
  assert.deepEqual(Object.keys(old.cards), ['bloque', 'fige', 'question', 'regle']);
  assert.deepEqual(old.ignored, []);
  assert.deepEqual(parseDiscordJson(JSON.stringify(five)), { ok: true, cards: EMBED_TEMPLATES, ignored: [] });
});

test('stockage : quatre dessins déjà gardés reviennent, avec le brief d’origine', () => {
  const mine = (title) => card({ title, fields: [{ name: 'A', value: '<:x:1>', inline: true }] });
  const four = { bloque: mine('1'), fige: mine('2'), question: mine('3'), regle: mine('4') };
  const loaded = loadCards(JSON.stringify(four), EMBED_TEMPLATES);
  assert.deepEqual(loaded, { ...four, brief: EMBED_TEMPLATES.brief });
  assert.equal(loaded.brief.fields.length, 4);
});

test('export : lisible (indenté), clés vides et champs entièrement vides omis', () => {
  const text = toDiscordJson(cards(card({ title: 'T', fields: [{ name: ' ', value: '', inline: false }] })));
  assert.match(text, /\n {2}"bloque": \{\n/);
  assert.deepEqual(JSON.parse(text).bloque, { embeds: [{ title: 'T' }] });
});

test('export : une adresse d’image non http(s) n’est jamais écrite', () => {
  const text = toDiscordJson(cards(card({ title: 'T', image: 'javascript:alert(1)', authorIcon: 'data:text/html,x', author: 'A' })));
  assert.doesNotMatch(text, /javascript|data:/);
});

test('aller-retour : le JSON copié se rouvre à l’identique', () => {
  const all = { ...EMBED_TEMPLATES, bloque: FULL };
  const back = parseDiscordJson(toDiscordJson(all));
  assert.deepEqual(back, { ok: true, cards: all, ignored: [] });
});

test('import : accepte un bloc de code Markdown autour du JSON', () => {
  const back = parseDiscordJson('```json\n{"regle":{"embeds":[{"title":"Fini"}]}}\n```');
  assert.deepEqual(back, { ok: true, cards: { regle: card({ title: 'Fini' }) }, ignored: [] });
});

test('import : signale ce que l’éditeur ne sait pas garder', () => {
  const back = parseDiscordJson(
    '{"regle":{"tts":true,"embeds":[{"title":"Fini","url":"https://example.com"},{"title":"2"}]},"autre":{}}',
  );
  assert.equal(back.ok, true);
  assert.deepEqual(back.ignored, ['autre', 'regle.tts', 'regle.embeds[1]', 'regle.embeds[0].url']);
});

test('import : refuse un texte qui n’est pas du JSON', () => {
  assert.deepEqual(parseDiscordJson('bonjour'), { ok: false, error: 'syntax' });
  assert.deepEqual(parseDiscordJson(''), { ok: false, error: 'syntax' });
});

test('import : refuse un JSON sans aucun des messages attendus', () => {
  assert.deepEqual(parseDiscordJson('{"autre":{}}'), { ok: false, error: 'noAlert' });
  assert.deepEqual(parseDiscordJson('[]'), { ok: false, error: 'noAlert' });
  assert.deepEqual(parseDiscordJson('null'), { ok: false, error: 'noAlert' });
});

test('import : refuse un mauvais type en nommant l’endroit', () => {
  const at = (msg) => parseDiscordJson(JSON.stringify({ bloque: msg }));
  const bad = (path) => ({ ok: false, error: 'type', path });
  assert.deepEqual(at('x'), bad('bloque'));
  assert.deepEqual(at({ content: 1 }), bad('bloque.content'));
  assert.deepEqual(at({ embeds: {} }), bad('bloque.embeds'));
  assert.deepEqual(at({ embeds: [{ title: {} }] }), bad('bloque.embeds[0].title'));
  assert.deepEqual(at({ embeds: [{ color: '#ff0000' }] }), bad('bloque.embeds[0].color'));
  assert.deepEqual(at({ embeds: [{ color: 16777216 }] }), bad('bloque.embeds[0].color'));
  assert.deepEqual(at({ embeds: [{ timestamp: 'hier' }] }), bad('bloque.embeds[0].timestamp'));
  assert.deepEqual(at({ embeds: [{ image: 'https://x.fr' }] }), bad('bloque.embeds[0].image'));
  assert.deepEqual(at({ embeds: [{ fields: [{ name: 'A', value: 3 }] }] }), bad('bloque.embeds[0].fields[0].value'));
});

test('image : seules les adresses http(s) sont affichables', () => {
  assert.equal(safeImageUrl(' https://example.com/a.png '), 'https://example.com/a.png');
  assert.equal(safeImageUrl('http://example.com/a.png'), 'http://example.com/a.png');
  for (const bad of [
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' java\nscript:alert(1)',
    'data:image/svg+xml,<svg onload=alert(1)>',
    'blob:https://example.com/x',
    '//example.com/a.png',
    '/a.png',
    'exemple',
    '',
  ]) {
    assert.equal(safeImageUrl(bad), null, bad);
  }
});

test('limites : la valeur exacte passe, un de plus est signalé', () => {
  const problems = (over) => checkCard(card({ title: 'T', ...over })).problems;
  const field = (over) => ({ fields: [{ name: 'N', value: 'V', inline: false, ...over }] });
  for (const [over, key, max] of [
    [(n) => ({ content: 'x'.repeat(n) }), 'content', 2000],
    [(n) => ({ title: 'x'.repeat(n) }), 'title', 256],
    [(n) => ({ description: 'x'.repeat(n) }), 'description', 4096],
    [(n) => ({ author: 'x'.repeat(n) }), 'author', 256],
    [(n) => ({ footer: 'x'.repeat(n) }), 'footer', 2048],
    [(n) => field({ name: 'x'.repeat(n) }), 'fields.0.name', 256],
    [(n) => field({ value: 'x'.repeat(n) }), 'fields.0.value', 1024],
  ]) {
    assert.deepEqual(problems(over(max)), [], key);
    assert.deepEqual(problems(over(max + 1)), [{ code: 'tooLong', key, count: max + 1, max }], key);
  }
});

test('limites : 25 champs au plus', () => {
  const fields = (n) => Array.from({ length: n }, () => ({ name: 'N', value: 'V', inline: true }));
  assert.deepEqual(checkCard(card({ fields: fields(25) })).problems, []);
  assert.deepEqual(checkCard(card({ fields: fields(26) })).problems, [
    { code: 'tooManyFields', key: 'fields', count: 26, max: 25 },
  ]);
});

test('limites : 6000 caractères en tout, la ligne du haut ne compte pas', () => {
  const over = (footer) =>
    checkCard(
      card({
        content: 'x'.repeat(500),
        title: 'x'.repeat(100),
        description: 'x'.repeat(4000),
        author: 'x'.repeat(100),
        footer: 'x'.repeat(footer),
        fields: [{ name: 'x'.repeat(100), value: 'x'.repeat(700), inline: false }],
      }),
    );
  assert.equal(over(1000).total, 6000);
  assert.deepEqual(over(1000).problems, []);
  assert.deepEqual(over(1001).problems, [{ code: 'totalTooLong', key: 'total', count: 6001, max: 6000 }]);
});

test('limites : un emoji compte pour un caractère', () => {
  assert.deepEqual(checkCard(card({ title: '🔔'.repeat(256) })).problems, []);
});

test('contrôle : carte vide, champ incomplet, icône sans texte et image invalide sont signalés', () => {
  assert.deepEqual(checkCard(card()).problems, [{ code: 'empty', key: 'title' }]);
  assert.deepEqual(checkCard(card({ title: 'T', fields: [{ name: 'A', value: ' ', inline: false }] })).problems, [
    { code: 'fieldIncomplete', key: 'fields.0.value' },
  ]);
  assert.deepEqual(checkCard(card({ title: 'T', image: 'javascript:alert(1)' })).problems, [
    { code: 'badUrl', key: 'image' },
  ]);
  assert.deepEqual(checkCard(card({ title: 'T', footerIcon: 'https://example.com/a.png' })).problems, [
    { code: 'iconAlone', key: 'footerIcon' },
  ]);
});

test('emoji : inséré au curseur, avec des espaces seulement où il en faut', () => {
  assert.deepEqual(insertAt('ab', '🔔', 1, 1), { value: 'a 🔔 b', caret: 5 });
  assert.deepEqual(insertAt('a b', '🔔', 2, 2), { value: 'a 🔔 b', caret: 5 });
  assert.deepEqual(insertAt('', '🔔', 0, 0), { value: '🔔 ', caret: 3 });
  assert.deepEqual(insertAt('a XX b', '🔔', 2, 4), { value: 'a 🔔 b', caret: 4 });
});

test('champs : monter, descendre, sans sortir de la liste', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moveItem(['a', 'b', 'c'], 1, 1), ['a', 'c', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 0, -1), ['a', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 1, 1), ['a', 'b']);
});

test('stockage : une carte gardée revient telle quelle, même incomplète', () => {
  const kept = { ...EMBED_TEMPLATES, fige: card({ title: 'Perso', image: 'https://', fields: [{ name: '', value: 'x', inline: true }] }) };
  assert.deepEqual(loadCards(JSON.stringify(kept), EMBED_TEMPLATES), kept);
});

test('stockage : absent ou abîmé, le modèle d’origine revient', () => {
  assert.deepEqual(loadCards(null, EMBED_TEMPLATES), EMBED_TEMPLATES);
  assert.deepEqual(loadCards('{oups', EMBED_TEMPLATES), EMBED_TEMPLATES);
  assert.deepEqual(loadCards('[1]', EMBED_TEMPLATES), EMBED_TEMPLATES);
  assert.deepEqual(
    loadCards('{"bloque":{"title":3,"fields":"x"},"regle":{"color":"url(x)","fields":[null]}}', EMBED_TEMPLATES),
    EMBED_TEMPLATES,
  );
});

test('emoji de serveur : le code passe l’aller-retour JSON tel quel', () => {
  const all = { ...EMBED_TEMPLATES, regle: card({ title: '<:fixe:111> Fini <a:bouge:112>' }) };
  assert.match(toDiscordJson(all), /<:fixe:111> Fini <a:bouge:112>/);
  assert.deepEqual(parseDiscordJson(toDiscordJson(all)).cards, all);
});

test('grille d’emojis : s’ouvre du côté où il y a la place, sans dépasser', () => {
  // Fenêtre de 844 px, 64 px pris par la barre du haut, 8 px de marge.
  assert.deepEqual(popoverPlacement({ top: 100, bottom: 130 }, 844), { side: 'bottom', maxHeight: 320 });
  assert.deepEqual(popoverPlacement({ top: 780, bottom: 810 }, 844), { side: 'top', maxHeight: 320 });
  assert.deepEqual(popoverPlacement({ top: 200, bottom: 230 }, 400), { side: 'bottom', maxHeight: 162 });
  assert.deepEqual(popoverPlacement({ top: 260, bottom: 290 }, 400), { side: 'top', maxHeight: 188 });
});
