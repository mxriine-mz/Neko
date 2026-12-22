/**
 * Lit le Markdown de Discord et rend un arbre de nœuds, sans jamais produire de
 * HTML : c'est `components/neko-embed/DiscordText` qui l'affiche avec React.
 * Un lien n'existe que s'il commence par http:// ou https://.
 */
export type InlineStyle = 'strong' | 'em' | 'u' | 's' | 'spoiler';

export type Inline =
  | string
  | { type: InlineStyle; children: Inline[] }
  | { type: 'code'; value: string }
  | { type: 'link'; href: string; children: Inline[] }
  | { type: 'emoji'; name: string; id: string; animated: boolean }
  | { type: 'mention'; kind: 'user' | 'role' | 'channel' | 'everyone' | 'here' }
  | { type: 'time'; seconds: number; style: string };

export type Block =
  | { type: 'text'; children: Inline[] }
  | { type: 'heading'; level: number; children: Inline[] }
  | { type: 'small'; children: Inline[] }
  | { type: 'item'; depth: number; marker: string; children: Inline[] }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'pre'; value: string };

// Bien au-delà des limites de Discord : borne le travail sur un texte collé énorme.
const MAX_LENGTH = 20000;
const MAX_DEPTH = 8;

// Les délimiteurs doubles d'abord, sinon `**` serait lu comme deux `*`.
const STYLES: [string, InlineStyle][] = [
  ['**', 'strong'],
  ['__', 'u'],
  ['~~', 's'],
  ['||', 'spoiler'],
  ['*', 'em'],
  ['_', 'em'],
];

const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}_]/u.test(c);
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);

/** Position du délimiteur fermant à partir de `from`, ou -1. */
function findClose(s: string, delim: string, from: number): number {
  const mark = delim[0];
  for (let j = from; j < s.length; j++) {
    if (s[j] === '\\') {
      j++;
      continue;
    }
    if (!s.startsWith(delim, j) || s[j + delim.length] === mark) continue;
    if (delim.length === 1) {
      if (s[j - 1] === mark) continue;
      if (mark === '*' && isSpace(s[j - 1])) continue;
      if (mark === '_' && isWord(s[j + 1])) continue;
    }
    if (j > from) return j;
  }
  return -1;
}

const TOKENS = {
  emoji: /<(a?):(\w+):(\d+)>/y,
  mention: /<(@&|@!?|#)\d+>/y,
  time: /<t:(-?\d{1,12})(?::([tTdDfFR]))?>/y,
  linkTarget: /\]\(<?(https?:\/\/[^\s<>)]+)>?\)/iy,
  url: /https?:\/\/[^\s<>]+/iy,
};

function matchAt(re: RegExp, s: string, i: number) {
  re.lastIndex = i;
  return re.exec(s);
}

/** Image d'un emoji de serveur, ou `null` si l'identifiant n'est pas fait de chiffres. */
export function emojiImageUrl(id: string, animated: boolean): string | null {
  if (!/^[0-9]{1,20}$/.test(id)) return null;
  return `https://cdn.discordapp.com/emojis/${id}.webp?size=48${animated ? '&animated=true' : ''}`;
}

const MENTIONS = { '@&': 'role', '@': 'user', '@!': 'user', '#': 'channel' } as const;

/** Nœud qui commence en `i` (hors styles), avec la position qui le suit. */
function tokenAt(s: string, i: number, depth: number): [Inline, number] | null {
  const c = s[i];
  if (c === '<') {
    let m = matchAt(TOKENS.emoji, s, i);
    if (m) {
      return [{ type: 'emoji', name: m[2], id: m[3], animated: m[1] === 'a' }, i + m[0].length];
    }
    m = matchAt(TOKENS.mention, s, i);
    if (m) {
      return [{ type: 'mention', kind: MENTIONS[m[1] as keyof typeof MENTIONS] }, i + m[0].length];
    }
    m = matchAt(TOKENS.time, s, i);
    if (m) return [{ type: 'time', seconds: Number(m[1]), style: m[2] ?? 'f' }, i + m[0].length];
  }
  if (c === '@') {
    for (const kind of ['everyone', 'here'] as const) {
      if (s.startsWith(kind, i + 1)) return [{ type: 'mention', kind }, i + 1 + kind.length];
    }
  }
  if (c === '[') {
    const end = s.indexOf(']', i);
    const m = end > i + 1 ? matchAt(TOKENS.linkTarget, s, end) : null;
    if (m) {
      const children = parseInline(s.slice(i + 1, end), depth + 1);
      return [{ type: 'link', href: m[1], children }, end + m[0].length];
    }
  }
  if ((c === 'h' || c === 'H') && !isWord(s[i - 1])) {
    const m = matchAt(TOKENS.url, s, i);
    if (m) {
      const href = m[0].replace(/[.,;:!?'")\]*_~|]{1,20}$/, '');
      return [{ type: 'link', href, children: [href] }, i + href.length];
    }
  }
  return null;
}

export function parseInline(text: string, depth = 0): Inline[] {
  const s = text.slice(0, MAX_LENGTH);
  if (depth > MAX_DEPTH) return s ? [s] : [];

  const out: Inline[] = [];
  let buffer = '';
  const push = (node: Inline) => {
    if (buffer) out.push(buffer);
    buffer = '';
    out.push(node);
  };
  // Délimiteurs sans fermeture plus loin : inutile de les rechercher à nouveau.
  const unclosed = new Set<string>();

  let i = 0;
  scan: while (i < s.length) {
    const c = s[i];

    if (c === '\\' && i + 1 < s.length && /[^\w\s]/.test(s[i + 1])) {
      buffer += s[i + 1];
      i += 2;
      continue;
    }

    if (c === '`' && !unclosed.has('`')) {
      const end = s.indexOf('`', i + 1);
      if (end === -1) unclosed.add('`');
      else if (end > i + 1) {
        push({ type: 'code', value: s.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    for (const [delim, type] of STYLES) {
      if (!s.startsWith(delim, i)) continue;
      if (unclosed.has(delim)) continue;
      if (delim === '*' && isSpace(s[i + 1])) continue;
      if (delim === '_' && isWord(s[i - 1])) continue;
      const end = findClose(s, delim, i + delim.length);
      if (end === -1) {
        unclosed.add(delim);
        continue;
      }
      push({ type, children: parseInline(s.slice(i + delim.length, end), depth + 1) });
      i = end + delim.length;
      continue scan;
    }

    const token = tokenAt(s, i, depth);
    if (token) {
      push(token[0]);
      i = token[1];
      continue;
    }

    buffer += c;
    i++;
  }
  if (buffer) out.push(buffer);
  return out;
}

/** Découpe en blocs un texte sans bloc de code. */
function parseLines(text: string, inQuote: boolean): Block[] {
  const out: Block[] = [];
  let plain: string[] = [];
  let quote: string[] = [];
  const flush = () => {
    if (plain.length) out.push({ type: 'text', children: parseInline(plain.join('\n')) });
    if (quote.length) out.push({ type: 'quote', blocks: parseLines(quote.join('\n'), true) });
    plain = [];
    quote = [];
  };

  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!inQuote && line.startsWith('>>> ')) {
      flush();
      quote = [line.slice(4), ...lines.slice(i + 1)];
      break;
    }
    if (!inQuote && line.startsWith('> ')) {
      if (plain.length) flush();
      quote.push(line.slice(2));
      continue;
    }
    if (quote.length) flush();

    const heading = /^(#{1,3}) +(\S.*)$/.exec(line);
    const small = /^-# +(\S.*)$/.exec(line);
    const item = /^( *)([-*]|\d{1,9}\.) +(\S.*)$/.exec(line);
    if (heading) {
      flush();
      out.push({ type: 'heading', level: heading[1].length, children: parseInline(heading[2]) });
    } else if (small) {
      flush();
      out.push({ type: 'small', children: parseInline(small[1]) });
    } else if (item) {
      flush();
      out.push({
        type: 'item',
        depth: Math.min(Math.floor(item[1].length / 2), 5),
        marker: /\d/.test(item[2]) ? item[2] : '•',
        children: parseInline(item[3]),
      });
    } else {
      plain.push(line);
    }
  }
  flush();
  return out;
}

export function parseBlocks(text: string): Block[] {
  // Un indice impair est le contenu d'un bloc ```…``` (groupe capturé par split).
  return text
    .slice(0, MAX_LENGTH)
    .split(/\n?```(?:[\w+-]*\n)?([^`]+)```\n?/)
    .flatMap((part, i): Block[] => {
      if (i % 2) return [{ type: 'pre', value: part.replace(/\n$/, '') }];
      return part ? parseLines(part, false) : [];
    });
}
