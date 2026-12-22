'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ClipboardPaste, Copy, RotateCcw } from 'lucide-react';
import {
  ALERT_KEYS,
  LIMITS,
  checkCard,
  loadCards,
  parseDiscordJson,
  toDiscordJson,
  type AlertKey,
  type Cards,
} from '@/lib/neko-embed';
import { EMBED_STORAGE_KEY, EMBED_TEMPLATES } from '@/config/neko-embed';
import { cn } from '@/lib/cn';
import { buttonVariants } from '@/components/ui/buttonVariants';
import { inputClass, labelClass } from '@/components/neko-embed/TextField';
import EmbedForm from '@/components/neko-embed/EmbedForm';
import EmbedPreview from '@/components/neko-embed/EmbedPreview';

type Notice = { tone: 'ok' | 'warn' | 'error'; text: string };

const TONES: Record<Notice['tone'], string> = {
  ok: 'text-emerald-400',
  warn: 'text-amber-400',
  error: 'text-red-400',
};

// Le stockage peut être refusé (navigation privée, quota) : la page marche sans.
function readStorage(): Cards {
  try {
    return loadCards(localStorage.getItem(EMBED_STORAGE_KEY), EMBED_TEMPLATES);
  } catch {
    return EMBED_TEMPLATES;
  }
}
function writeStorage(cards: Cards): boolean {
  try {
    localStorage.setItem(EMBED_STORAGE_KEY, JSON.stringify(cards));
    return true;
  } catch {
    return false;
  }
}

/** Éditeur des messages : les alertes et le brief. Rendu dans le navigateur seulement (cf. EmbedEditorLoader). */
export default function EmbedEditor() {
  const t = useTranslations('NekoEmbed');
  const [cards, setCards] = useState(readStorage);
  const [selected, setSelected] = useState<AlertKey>('bloque');
  const [stored, setStored] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [panel, setPanel] = useState<{ mode: 'paste' | 'manualCopy'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  // Change quand une carte est remplacée d'un bloc : le formulaire repart à neuf.
  const [version, setVersion] = useState(0);

  const card = cards[selected];
  const { total, problems } = checkCard(card);
  const problemCount = (key: AlertKey) => checkCard(cards[key]).problems.length;

  function update(next: Cards) {
    setCards(next);
    setStored(writeStorage(next));
    setNotice(null);
  }

  function select(key: AlertKey) {
    setSelected(key);
    setConfirmReset(false);
    setNotice(null);
  }

  async function copy() {
    const json = toDiscordJson(cards);
    try {
      await navigator.clipboard.writeText(json);
    } catch {
      setPanel({ mode: 'manualCopy', text: json });
      setNotice({ tone: 'warn', text: t('copyFailed') });
      return;
    }
    setPanel(null);
    const toFix = ALERT_KEYS.filter((key) => problemCount(key) > 0).map((key) => t(`alerts.${key}.label`));
    setNotice(
      toFix.length
        ? { tone: 'warn', text: t('copiedWithProblems', { alerts: toFix.join(', ') }) }
        : { tone: 'ok', text: t('copied') },
    );
  }

  function openPasted() {
    const result = parseDiscordJson(panel?.text ?? '');
    if (!result.ok) {
      const path = 'path' in result ? result.path : '';
      setNotice({ tone: 'error', text: t(`pasteErrors.${result.error}`, { path }) });
      return;
    }
    update({ ...cards, ...result.cards });
    setVersion((v) => v + 1);
    setPanel(null);
    setConfirmReset(false);
    setNotice(
      result.ignored.length
        ? { tone: 'warn', text: t('openedPartly', { keys: result.ignored.slice(0, 5).join(', ') }) }
        : { tone: 'ok', text: t('opened') },
    );
  }

  function reset() {
    update({ ...cards, [selected]: EMBED_TEMPLATES[selected] });
    setVersion((v) => v + 1);
    setConfirmReset(false);
    setNotice({ tone: 'ok', text: t('resetDone') });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'gap-2')}
            onClick={copy}
          >
            <Copy className="h-4 w-4" />
            {t('copy')}
          </button>
          <button
            type="button"
            className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'gap-2')}
            aria-expanded={panel?.mode === 'paste'}
            onClick={() => {
              setPanel(panel?.mode === 'paste' ? null : { mode: 'paste', text: '' });
              setNotice(null);
            }}
          >
            <ClipboardPaste className="h-4 w-4" />
            {t('paste')}
          </button>
        </div>
        <p role="status" className={cn('text-sm', notice ? TONES[notice.tone] : 'text-zinc-500')}>
          {notice?.text ?? (stored ? t('stored') : t('notStored'))}
        </p>
        {panel && (
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
            <textarea
              autoFocus
              rows={8}
              spellCheck={false}
              aria-label={t(panel.mode === 'paste' ? 'pasteLabel' : 'manualCopyLabel')}
              placeholder={t('pasteLabel')}
              readOnly={panel.mode === 'manualCopy'}
              value={panel.text}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setPanel({ mode: 'paste', text: e.target.value })}
              className={cn(inputClass, 'border-white/10 font-mono focus:border-sky-500/50')}
            />
            <div className="flex flex-wrap gap-3">
              {panel.mode === 'paste' && (
                <button
                  type="button"
                  className={buttonVariants({ variant: 'primary', size: 'sm' })}
                  onClick={openPasted}
                >
                  {t('open')}
                </button>
              )}
              <button
                type="button"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                onClick={() => {
                  setPanel(null);
                  setNotice(null);
                }}
              >
                {t('close')}
              </button>
            </div>
          </div>
        )}
      </div>

      <div role="group" aria-label={t('chooseAlert')} className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {ALERT_KEYS.map((key) => {
          const count = problemCount(key);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={key === selected}
              onClick={() => select(key)}
              className={cn(
                // Nombre impair : la dernière tuile prend toute la ligne sur deux colonnes.
                'rounded-xl border p-3 text-left transition last:col-span-2 sm:p-4 lg:last:col-span-1',
                key === selected
                  ? 'border-sky-500/60 bg-sky-500/10'
                  : 'border-white/10 bg-white/[0.02] hover:bg-white/5',
              )}
            >
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span
                  aria-hidden
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-zinc-600"
                  style={cards[key].color ? { backgroundColor: cards[key].color } : undefined}
                />
                {t(`alerts.${key}.label`)}
              </span>
              <span className="mt-1 block text-xs text-zinc-500">{t(`alerts.${key}.description`)}</span>
              {count > 0 && (
                <span className="mt-1 block text-xs text-red-400">{t('toFix', { count })}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <section aria-label={t('form')} className="min-w-0 space-y-5">
          {selected === 'brief' && (
            <p className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-sm text-zinc-300">
              {t('briefNote')}
            </p>
          )}
          <EmbedForm
            key={`${selected}-${version}`}
            card={card}
            problems={problems}
            onChange={(next) => update({ ...cards, [selected]: next })}
          />
          <div className="flex flex-wrap items-center gap-3 border-t border-white/5 pt-5">
            {confirmReset ? (
              <>
                <span className="text-sm text-zinc-300">{t('confirmReset')}</span>
                <button
                  type="button"
                  className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'text-red-400' })}
                  onClick={reset}
                >
                  {t('resetYes')}
                </button>
                <button
                  type="button"
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                  onClick={() => setConfirmReset(false)}
                >
                  {t('cancel')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'gap-2')}
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw className="h-4 w-4" />
                {t('reset')}
              </button>
            )}
          </div>
        </section>

        <section
          aria-label={t('preview.title')}
          className="min-w-0 space-y-2 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 className={labelClass}>{t('preview.title')}</h2>
            <span
              className={cn('text-xs tabular-nums', total > LIMITS.total ? 'text-red-400' : 'text-zinc-600')}
            >
              {t('total', { count: total, max: LIMITS.total })}
            </span>
          </div>
          <EmbedPreview key={`${selected}-${version}`} card={card} />
          {problems
            .filter((p) => p.code === 'totalTooLong' || p.code === 'empty')
            .map((p) => (
              <p key={p.code} className="text-xs text-red-400">
                {t(`problems.${p.code}`, { count: p.count ?? 0, max: p.max ?? 0 })}
              </p>
            ))}
        </section>
      </div>
    </div>
  );
}
