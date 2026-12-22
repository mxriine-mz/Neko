'use client';

import { useId, useRef } from 'react';
import { countChars, insertAt } from '@/lib/neko-embed';
import { cn } from '@/lib/cn';
import EmojiPicker from '@/components/neko-embed/EmojiPicker';

// text-base sur téléphone : en dessous de 16 px, iOS zoome à la saisie.
export const inputClass =
  'w-full rounded-lg border bg-white/5 px-3 py-2 text-base text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:bg-white/[0.07] sm:text-sm';
export const labelClass = 'text-xs font-medium uppercase tracking-wide text-zinc-500';

/** Saisie avec libellé, compteur si `max`, emojis si `emoji`, et ses erreurs. */
export default function TextField({
  label,
  hint,
  value,
  onChange,
  max,
  rows,
  emoji = false,
  placeholder,
  errors,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  max?: number;
  /** Présent : zone de texte sur plusieurs lignes. */
  rows?: number;
  emoji?: boolean;
  placeholder?: string;
  errors: string[];
}) {
  const id = useId();
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const visited = useRef(false);
  const count = countChars(value);
  const invalid = errors.length > 0;

  function insert(code: string) {
    const el = input.current;
    if (!el) return;
    // Jamais visité : son curseur ne veut rien dire, on ajoute à la fin.
    const start = visited.current ? el.selectionStart : value.length;
    const end = visited.current ? el.selectionEnd : value.length;
    const next = insertAt(value, code, start, end);
    onChange(next.value);
    visited.current = true;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  }

  const common = {
    id,
    ref: input,
    value,
    placeholder,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
    onFocus: () => {
      visited.current = true;
    },
    'aria-invalid': invalid,
    'aria-describedby': invalid || hint ? `${id}-note` : undefined,
    className: cn(
      inputClass,
      'block',
      emoji && 'pr-10',
      invalid ? 'border-red-500/60' : 'border-white/10 focus:border-sky-500/50',
    ),
  };

  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={labelClass}>
          {label}
        </label>
        {max !== undefined && (
          <span className={cn('text-xs tabular-nums', count > max ? 'text-red-400' : 'text-zinc-600')}>
            {count} / {max}
          </span>
        )}
      </div>
      <div className="relative">
        {rows ? <textarea {...common} rows={rows} /> : <input type="text" {...common} />}
        {emoji && (
          <div className="absolute top-1 right-1.5">
            <EmojiPicker label={label} onSelect={insert} />
          </div>
        )}
      </div>
      {(invalid || hint) && (
        <p id={`${id}-note`} className={cn('text-xs', invalid ? 'text-red-400' : 'text-zinc-500')}>
          {invalid ? errors.join(' ') : hint}
        </p>
      )}
    </div>
  );
}
