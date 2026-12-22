/**
 * Règles de l'éditeur de messages (/neko-embed) : conversion vers et depuis la
 * forme « embed » de l'API Discord, limites, stockage. Fonctions pures, testées
 * par `npm test`. Rien ici n'appelle le réseau.
 */
/** Messages à dessiner : quatre alertes, puis le brief du matin. */
export const ALERT_KEYS = ['bloque', 'fige', 'question', 'regle', 'brief'] as const;
export type AlertKey = (typeof ALERT_KEYS)[number];

export type CardField = { name: string; value: string; inline: boolean };

/** Une carte telle que le formulaire la manipule : une saisie invalide y est gardée. */
export type Card = {
  /** Ligne au-dessus de la carte. */
  content: string;
  title: string;
  description: string;
  /** `#rrggbb`, ou vide pour la couleur par défaut de Discord. */
  color: string;
  image: string;
  thumbnail: string;
  author: string;
  authorIcon: string;
  footer: string;
  footerIcon: string;
  /** Date ISO 8601, ou vide. */
  timestamp: string;
  fields: CardField[];
};
export type TextKey = Exclude<keyof Card, 'fields'>;
export type Cards = Record<AlertKey, Card>;

/** Limites documentées par Discord (Message Resource, Embed Limits). */
export const LIMITS = {
  content: 2000,
  title: 256,
  description: 4096,
  author: 256,
  footer: 2048,
  fieldName: 256,
  fieldValue: 1024,
  fields: 25,
  total: 6000,
} as const;

const emptyCard = (): Card => ({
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
});

/** Longueur vue par Discord : espaces de bord retirés, un emoji simple compte pour un. */
export const countChars = (s: string): number => [...s.trim()].length;

/** L'adresse si elle est en http(s), sinon `null`. Seule porte vers un `src`. */
export function safeImageUrl(value: string): string | null {
  const url = value.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    return new URL(url).href;
  } catch {
    return null;
  }
}

// ── Contrôle ────────────────────────────────────────────────────────────────

export type Problem = {
  code:
    | 'empty'
    | 'tooLong'
    | 'tooManyFields'
    | 'totalTooLong'
    | 'fieldIncomplete'
    | 'badUrl'
    | 'iconAlone';
  /** Saisie concernée : `title`, `fields.0.name`, `total`… */
  key: string;
  count?: number;
  max?: number;
};

const isBlankField = (f: CardField) => !f.name.trim() && !f.value.trim();

export function checkCard(card: Card): { total: number; problems: Problem[] } {
  const problems: Problem[] = [];
  let total = 0;
  const measure = (key: string, value: string, max: number, inTotal = true) => {
    const count = countChars(value);
    if (inTotal) total += count;
    if (count > max) problems.push({ code: 'tooLong', key, count, max });
  };

  measure('content', card.content, LIMITS.content, false);
  measure('title', card.title, LIMITS.title);
  measure('description', card.description, LIMITS.description);
  measure('author', card.author, LIMITS.author);
  measure('footer', card.footer, LIMITS.footer);

  card.fields.forEach((f, i) => {
    measure(`fields.${i}.name`, f.name, LIMITS.fieldName);
    measure(`fields.${i}.value`, f.value, LIMITS.fieldValue);
    if (isBlankField(f)) return;
    for (const part of ['name', 'value'] as const) {
      if (!f[part].trim()) problems.push({ code: 'fieldIncomplete', key: `fields.${i}.${part}` });
    }
  });
  const fieldCount = card.fields.filter((f) => !isBlankField(f)).length;
  if (fieldCount > LIMITS.fields) {
    problems.push({ code: 'tooManyFields', key: 'fields', count: fieldCount, max: LIMITS.fields });
  }
  if (total > LIMITS.total) {
    problems.push({ code: 'totalTooLong', key: 'total', count: total, max: LIMITS.total });
  }

  for (const key of ['image', 'thumbnail', 'authorIcon', 'footerIcon'] as const) {
    if (card[key].trim() && !safeImageUrl(card[key])) problems.push({ code: 'badUrl', key });
  }
  // Discord n'affiche une icône qu'à côté d'un texte.
  for (const [icon, text] of [['authorIcon', 'author'], ['footerIcon', 'footer']] as const) {
    if (card[icon].trim() && !card[text].trim()) problems.push({ code: 'iconAlone', key: icon });
  }
  if (total === 0 && !safeImageUrl(card.image) && !safeImageUrl(card.thumbnail)) {
    problems.unshift({ code: 'empty', key: 'title' });
  }
  return { total, problems };
}

// ── Vers Discord ────────────────────────────────────────────────────────────

function toMessage(card: Card) {
  const text = (s: string) => (s.trim() ? s : undefined);
  const url = (s: string) => (safeImageUrl(s) ? s.trim() : undefined);
  const media = (s: string) => (url(s) ? { url: url(s) } : undefined);
  const fields = card.fields.filter((f) => !isBlankField(f));

  // JSON.stringify omet les clés `undefined`.
  return {
    content: text(card.content),
    embeds: [
      {
        title: text(card.title),
        description: text(card.description),
        color: card.color ? parseInt(card.color.slice(1), 16) : undefined,
        fields: fields.length ? fields : undefined,
        author: text(card.author) && { name: card.author, icon_url: url(card.authorIcon) },
        footer: text(card.footer) && { text: card.footer, icon_url: url(card.footerIcon) },
        image: media(card.image),
        thumbnail: media(card.thumbnail),
        timestamp: card.timestamp || undefined,
      },
    ],
  };
}

export function toDiscordJson(cards: Cards): string {
  const out = Object.fromEntries(ALERT_KEYS.map((key) => [key, toMessage(cards[key])]));
  return JSON.stringify(out, null, 2);
}

// ── Depuis Discord ──────────────────────────────────────────────────────────

export type ParseResult =
  | { ok: true; cards: Partial<Cards>; ignored: string[] }
  | { ok: false; error: 'syntax' | 'noAlert' }
  | { ok: false; error: 'type'; path: string };

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

class TypeProblem extends Error {}

/** Lit un objet JSON clé par clé, en notant celles que l'éditeur ne connaît pas. */
class Reader {
  private readonly source: Json;
  private readonly path: string;
  private readonly ignored: string[];

  constructor(value: unknown, path: string, known: string[], ignored: string[]) {
    if (!isObject(value)) throw new TypeProblem(path);
    this.source = value;
    this.path = path;
    this.ignored = ignored;
    for (const key of Object.keys(value)) {
      if (!known.includes(key)) ignored.push(`${path}.${key}`);
    }
  }

  private get(key: string): unknown {
    return this.source[key] ?? undefined;
  }

  fail(key: string): never {
    throw new TypeProblem(`${this.path}.${key}`);
  }

  string(key: string): string {
    const v = this.get(key) ?? '';
    return typeof v === 'string' ? v : this.fail(key);
  }

  boolean(key: string): boolean {
    const v = this.get(key) ?? false;
    return typeof v === 'boolean' ? v : this.fail(key);
  }

  color(key: string): string {
    const v = this.get(key);
    if (v === undefined) return '';
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 0xffffff) this.fail(key);
    return `#${(v as number).toString(16).padStart(6, '0')}`;
  }

  date(key: string): string {
    const v = this.string(key);
    if (!v) return '';
    const date = new Date(v);
    return Number.isNaN(date.getTime()) ? this.fail(key) : date.toISOString();
  }

  list(key: string): unknown[] {
    const v = this.get(key) ?? [];
    return Array.isArray(v) ? v : this.fail(key);
  }

  child(key: string, known: string[]): Reader {
    return new Reader(this.get(key) ?? {}, `${this.path}.${key}`, known, this.ignored);
  }
}

function fromMessage(value: unknown, path: string, ignored: string[]): Card {
  const message = new Reader(value, path, ['content', 'embeds'], ignored);
  const embeds = message.list('embeds');
  embeds.slice(1).forEach((_, i) => ignored.push(`${path}.embeds[${i + 1}]`));

  const at = `${path}.embeds[0]`;
  const embed = new Reader(
    embeds.length ? embeds[0] : {},
    at,
    ['title', 'description', 'color', 'fields', 'author', 'footer', 'image', 'thumbnail', 'timestamp'],
    ignored,
  );
  const author = embed.child('author', ['name', 'icon_url']);
  const footer = embed.child('footer', ['text', 'icon_url']);

  return {
    content: message.string('content'),
    title: embed.string('title'),
    description: embed.string('description'),
    color: embed.color('color'),
    image: embed.child('image', ['url']).string('url'),
    thumbnail: embed.child('thumbnail', ['url']).string('url'),
    author: author.string('name'),
    authorIcon: author.string('icon_url'),
    footer: footer.string('text'),
    footerIcon: footer.string('icon_url'),
    timestamp: embed.date('timestamp'),
    fields: embed.list('fields').map((item, i) => {
      const field = new Reader(item, `${at}.fields[${i}]`, ['name', 'value', 'inline'], ignored);
      return {
        name: field.string('name'),
        value: field.string('value'),
        inline: field.boolean('inline'),
      };
    }),
  };
}

/** Relit un JSON collé. En cas d'erreur, rien n'est rendu : tout ou rien. */
export function parseDiscordJson(text: string): ParseResult {
  // Le chat rend souvent le JSON dans un bloc de code.
  const source = text.trim().replace(/^```\w*\s*/, '').replace(/\s*```$/, '');
  let root: unknown;
  try {
    root = JSON.parse(source);
  } catch {
    return { ok: false, error: 'syntax' };
  }
  if (!isObject(root)) return { ok: false, error: 'noAlert' };

  const found = ALERT_KEYS.filter((key) => Object.hasOwn(root, key));
  if (!found.length) return { ok: false, error: 'noAlert' };

  const ignored = Object.keys(root).filter((key) => !(ALERT_KEYS as readonly string[]).includes(key));
  const cards: Partial<Cards> = {};
  try {
    for (const key of found) cards[key] = fromMessage(root[key], key, ignored);
  } catch (e) {
    if (e instanceof TypeProblem) return { ok: false, error: 'type', path: e.message };
    throw e;
  }
  return { ok: true, cards, ignored };
}

// ── Stockage du navigateur ──────────────────────────────────────────────────

function isCard(value: unknown): value is Card {
  if (!isObject(value)) return false;
  return Object.entries(emptyCard()).every(([key, blank]) => {
    const v = value[key];
    if (key === 'color') return v === '' || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v));
    if (key === 'timestamp') return v === '' || (typeof v === 'string' && !Number.isNaN(Date.parse(v)));
    if (typeof blank === 'string') return typeof v === 'string';
    return (
      Array.isArray(v) &&
      v.every(
        (f) =>
          isObject(f) &&
          typeof f.name === 'string' &&
          typeof f.value === 'string' &&
          typeof f.inline === 'boolean',
      )
    );
  });
}

/** Cartes gardées dans le navigateur ; une carte absente ou abîmée reprend son modèle. */
export function loadCards(raw: string | null, templates: Cards): Cards {
  let stored: unknown = null;
  try {
    stored = JSON.parse(raw ?? 'null');
  } catch {
    // Contenu illisible : on repart des modèles.
  }
  const pick = (key: AlertKey): Card => {
    const card = isObject(stored) ? stored[key] : null;
    return isCard(card) ? card : templates[key];
  };
  return Object.fromEntries(ALERT_KEYS.map((key) => [key, pick(key)])) as Cards;
}

// ── Gestes de l'éditeur ─────────────────────────────────────────────────────

/** Insère `code` à la place de la sélection, détaché des mots voisins par une espace. */
export function insertAt(value: string, code: string, start: number, end: number) {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const spaceBefore = before && !/\s$/.test(before) ? ' ' : '';
  const spaceAfter = /^\s/.test(after) ? '' : ' ';
  const inserted = spaceBefore + code + spaceAfter;
  return { value: before + inserted + after, caret: start + inserted.length };
}

export function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
