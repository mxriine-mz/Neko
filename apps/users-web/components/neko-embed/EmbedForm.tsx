'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import {
  LIMITS,
  moveItem,
  type Card,
  type CardField,
  type Problem,
  type TextKey,
} from '@/lib/neko-embed';
import { cn } from '@/lib/cn';
import { buttonVariants } from '@/components/ui/buttonVariants';
import TextField, { inputClass, labelClass } from '@/components/neko-embed/TextField';

const iconButton =
  'rounded-md border border-white/10 p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent';
const checkbox = 'h-4 w-4 rounded border-white/20 bg-white/5 accent-sky-500';

/** Date ISO → valeur d'un champ `datetime-local`, à l'heure du navigateur. */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function EmbedForm({
  card,
  problems,
  onChange,
}: {
  card: Card;
  problems: Problem[];
  onChange: (card: Card) => void;
}) {
  const t = useTranslations('NekoEmbed');
  const colorId = useId();
  const [timeVersion, setTimeVersion] = useState(0);

  const set = (key: TextKey, value: string) => onChange({ ...card, [key]: value });
  const setFields = (fields: CardField[]) => onChange({ ...card, fields });
  const setField = (index: number, part: Partial<CardField>) =>
    setFields(card.fields.map((f, i) => (i === index ? { ...f, ...part } : f)));

  const errorsOf = (key: string) =>
    problems
      .filter((p) => p.key === key)
      .map((p) => t(`problems.${p.code}`, { count: p.count ?? 0, max: p.max ?? 0 }));

  const text = (key: TextKey, options: { max?: number; rows?: number; emoji?: boolean; hint?: string } = {}) => (
    <TextField
      label={t(`fields.${key}`)}
      value={card[key]}
      onChange={(value) => set(key, value)}
      errors={errorsOf(key)}
      {...options}
    />
  );
  const url = (key: TextKey) => (
    <TextField
      label={t(`fields.${key}`)}
      value={card[key]}
      onChange={(value) => set(key, value)}
      errors={errorsOf(key)}
      placeholder="https://…"
    />
  );

  return (
    <div className="space-y-5">
      {text('content', { max: LIMITS.content, rows: 2, emoji: true, hint: t('contentHint') })}
      {text('title', { max: LIMITS.title, emoji: true })}
      {text('description', { max: LIMITS.description, rows: 6, emoji: true })}

      <div className="space-y-1.5">
        <label htmlFor={colorId} className={labelClass}>
          {t('fields.color')}
        </label>
        <div className="flex items-center gap-3">
          <input
            id={colorId}
            type="color"
            value={card.color || '#1e1f22'}
            onChange={(e) => set('color', e.target.value)}
            className="h-10 w-14 cursor-pointer rounded-lg border border-white/10 bg-white/5 p-1"
          />
          <span className="font-mono text-sm text-zinc-400">{card.color || t('noColor')}</span>
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="flex w-full items-baseline justify-between gap-3">
          <span className={labelClass}>{t('fields.fields')}</span>
          <span
            className={cn(
              'text-xs tabular-nums',
              card.fields.length > LIMITS.fields ? 'text-red-400' : 'text-zinc-600',
            )}
          >
            {card.fields.length} / {LIMITS.fields}
          </span>
        </legend>
        {card.fields.map((field, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-zinc-300">{t('fieldNumber', { n: i + 1 })}</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  className={iconButton}
                  aria-label={t('moveUp', { n: i + 1 })}
                  disabled={i === 0}
                  onClick={() => setFields(moveItem(card.fields, i, -1))}
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={t('moveDown', { n: i + 1 })}
                  disabled={i === card.fields.length - 1}
                  onClick={() => setFields(moveItem(card.fields, i, 1))}
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={cn(iconButton, 'hover:text-red-400')}
                  aria-label={t('removeField', { n: i + 1 })}
                  onClick={() => setFields(card.fields.filter((_, index) => index !== i))}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <TextField
              label={t('fieldName')}
              value={field.name}
              onChange={(name) => setField(i, { name })}
              max={LIMITS.fieldName}
              emoji
              errors={errorsOf(`fields.${i}.name`)}
            />
            <TextField
              label={t('fieldValue')}
              value={field.value}
              onChange={(value) => setField(i, { value })}
              max={LIMITS.fieldValue}
              rows={2}
              emoji
              errors={errorsOf(`fields.${i}.value`)}
            />
            <label className="flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={field.inline}
                onChange={(e) => setField(i, { inline: e.target.checked })}
                className={checkbox}
              />
              {t('inline')}
            </label>
          </div>
        ))}
        {errorsOf('fields').map((error) => (
          <p key={error} className="text-xs text-red-400">
            {error}
          </p>
        ))}
        <button
          type="button"
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'gap-1.5')}
          onClick={() => setFields([...card.fields, { name: '', value: '', inline: false }])}
        >
          <Plus className="h-4 w-4" />
          {t('addField')}
        </button>
      </fieldset>

      {url('image')}
      {url('thumbnail')}
      <div className="grid gap-5 sm:grid-cols-2">
        {text('author', { max: LIMITS.author, emoji: true })}
        {url('authorIcon')}
        {text('footer', { max: LIMITS.footer, emoji: true })}
        {url('footerIcon')}
      </div>

      <div className="space-y-2">
        <label className="flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
          <input
            type="checkbox"
            checked={card.timestamp !== ''}
            onChange={(e) => set('timestamp', e.target.checked ? new Date().toISOString() : '')}
            className={checkbox}
          />
          {t('showTime')}
        </label>
        {card.timestamp && (
          <div className="flex flex-wrap items-center gap-2">
            {/* Non contrôlé : une date en cours de saisie est vide pour le navigateur. */}
            <input
              key={timeVersion}
              type="datetime-local"
              aria-label={t('fields.timestamp')}
              defaultValue={toLocalInput(card.timestamp)}
              onChange={(e) => {
                const date = new Date(e.target.value);
                if (!Number.isNaN(date.getTime())) set('timestamp', date.toISOString());
              }}
              className={cn(inputClass, 'max-w-60 border-white/10 focus:border-sky-500/50')}
            />
            <button
              type="button"
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              onClick={() => {
                set('timestamp', new Date().toISOString());
                setTimeVersion((v) => v + 1);
              }}
            >
              {t('now')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
