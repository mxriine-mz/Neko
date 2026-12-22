'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Smile } from 'lucide-react';
import { EMBED_EMOJIS } from '@/config/neko-embed-emojis';
import { popoverPlacement, type Placement } from '@/lib/popover';
import { cn } from '@/lib/cn';
import CustomEmoji from '@/components/neko-embed/CustomEmoji';
import {
  loadServerEmojis,
  type ServerEmojisResult,
} from '@/components/neko-embed/serverEmojisClient';

/** Minuscules et sans accents, pour que « regle » trouve « réglé ». */
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-2 last:mb-0">
      <div className="mb-1 truncate text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
        {title}
      </div>
      <div className="grid grid-cols-7 gap-0.5">{children}</div>
    </div>
  );
}

function EmojiButton({
  label,
  title,
  onClick,
  children,
}: {
  label: string;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="grid h-8 w-8 place-items-center overflow-hidden rounded-lg text-lg transition hover:bg-white/10"
    >
      {children}
    </button>
  );
}

/** Ce qu'il y a à dire des emojis de serveur : attente, connexion, panne… */
function ServerNotice({ result }: { result: ServerEmojisResult | null }) {
  const t = useTranslations('NekoEmbed.serverEmojis');
  const locale = useLocale();
  let text: string | null = null;
  if (!result) text = t('loading');
  else if ('error' in result) text = t(`errors.${result.error}`);
  else if (result.incomplete) text = t('incomplete');
  else if (result.servers.length === 0) text = t('none');
  if (!text) return null;

  return (
    <div className="mb-3 rounded-lg bg-white/5 p-2 text-xs text-zinc-400">
      <p role="status">{text}</p>
      {result && 'error' in result && result.error === 'session' && (
        <a
          href={`/api/auth/signin?callbackUrl=${encodeURIComponent(`/${locale}/neko-embed`)}`}
          className="mt-1 inline-block font-medium text-sky-400 hover:underline"
        >
          {t('login')}
        </a>
      )}
    </div>
  );
}

/** Bouton et grille d'emojis. Ne prend pas le focus du champ en cours. */
export default function EmojiPicker({
  label,
  onSelect,
}: {
  label: string;
  onSelect: (emoji: string) => void;
}) {
  const t = useTranslations('NekoEmbed');
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<ServerEmojisResult | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const open = placement !== null;

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setPlacement(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlacement(null);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function toggle(button: HTMLElement) {
    if (open) return setPlacement(null);
    // visualViewport : la hauteur qui reste quand le clavier du téléphone est ouvert.
    const height = window.visualViewport?.height ?? window.innerHeight;
    setPlacement(popoverPlacement(button.getBoundingClientRect(), height));
    loadServerEmojis().then(setResult);
  }

  function pick(code: string) {
    onSelect(code);
    setPlacement(null);
  }

  const search = plain(query.trim());
  const servers = (result && 'servers' in result ? result.servers : [])
    .map((s) => ({ name: s.name, emojis: s.emojis.filter((e) => plain(e.name).includes(search)) }))
    .filter((s) => s.emojis.length > 0);
  const groups = EMBED_EMOJIS.map((g) => ({
    key: g.key,
    items: g.items.filter(([emoji, words]) => emoji === query || plain(words).includes(search)),
  })).filter((g) => g.items.length > 0);

  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-label={`${t('insertEmoji')} · ${label}`}
        aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => toggle(e.currentTarget)}
        className="rounded-md p-1.5 text-zinc-500 transition hover:bg-white/10 hover:text-white"
      >
        <Smile className="h-4 w-4" />
      </button>
      {placement && (
        <div
          style={{ maxHeight: placement.maxHeight }}
          className={cn(
            'absolute right-0 z-20 w-[272px] overflow-y-auto rounded-xl border border-white/10 bg-zinc-900 p-3 shadow-2xl shadow-black/60',
            placement.side === 'bottom' ? 'top-full' : 'bottom-full',
          )}
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchEmoji')}
            aria-label={t('searchEmoji')}
            className="mb-2 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-base outline-none focus:border-sky-500/50 sm:text-sm"
          />
          <ServerNotice result={result} />
          {servers.length + groups.length === 0 && (
            <p className="text-sm text-zinc-500">{t('noEmoji')}</p>
          )}
          {servers.map((s, i) => (
            <Group key={i} title={s.name}>
              {s.emojis.map((e) => (
                <EmojiButton
                  key={e.id}
                  label={`:${e.name}:`}
                  title={`:${e.name}:`}
                  onClick={() => pick(`<${e.animated ? 'a' : ''}:${e.name}:${e.id}>`)}
                >
                  <CustomEmoji
                    id={e.id}
                    name={e.name}
                    animated={e.animated}
                    className="h-6 w-6 object-contain"
                  />
                </EmojiButton>
              ))}
            </Group>
          ))}
          {groups.map((g) => (
            <Group key={g.key} title={t(`emojis.${g.key}`)}>
              {g.items.map(([emoji, words]) => (
                <EmojiButton key={emoji} label={emoji} title={words} onClick={() => pick(emoji)}>
                  {emoji}
                </EmojiButton>
              ))}
            </Group>
          ))}
        </div>
      )}
    </span>
  );
}
