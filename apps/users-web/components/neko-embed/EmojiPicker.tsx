'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Smile } from 'lucide-react';
import { EMBED_EMOJIS } from '@/config/neko-embed-emojis';

/** Minuscules et sans accents, pour que « regle » trouve « réglé ». */
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Bouton et grille d'emojis. Ne prend pas le focus du champ en cours. */
export default function EmojiPicker({
  label,
  onSelect,
}: {
  label: string;
  onSelect: (emoji: string) => void;
}) {
  const t = useTranslations('NekoEmbed');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const groups = EMBED_EMOJIS.map((g) => ({
    key: g.key,
    items: g.items.filter(([emoji, words]) => emoji === query || plain(words).includes(plain(query.trim()))),
  })).filter((g) => g.items.length > 0);

  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-label={`${t('insertEmoji')} · ${label}`}
        aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
        className="rounded-md p-1.5 text-zinc-500 transition hover:bg-white/10 hover:text-white"
      >
        <Smile className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-20 mt-1 max-h-72 w-[272px] overflow-y-auto rounded-xl border border-white/10 bg-zinc-900 p-3 shadow-2xl shadow-black/60">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchEmoji')}
            aria-label={t('searchEmoji')}
            className="mb-2 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-base outline-none focus:border-sky-500/50 sm:text-sm"
          />
          {groups.length === 0 && <p className="text-sm text-zinc-500">{t('noEmoji')}</p>}
          {groups.map((g) => (
            <div key={g.key} className="mb-2 last:mb-0">
              <div className="mb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
                {t(`emojis.${g.key}`)}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {g.items.map(([emoji, words]) => (
                  <button
                    key={emoji}
                    type="button"
                    title={words}
                    aria-label={emoji}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onSelect(emoji);
                      setOpen(false);
                    }}
                    className="grid h-8 w-8 place-items-center rounded-lg text-lg transition hover:bg-white/10"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </span>
  );
}
