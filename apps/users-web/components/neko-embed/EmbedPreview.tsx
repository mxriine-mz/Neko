'use client';

/* eslint-disable @next/next/no-img-element */
import { useFormatter, useTranslations } from 'next-intl';
import { safeImageUrl, type Card } from '@/lib/neko-embed';
import { cn } from '@/lib/cn';
import DiscordText from '@/components/neko-embed/DiscordText';

/** Image extérieure : adresse vérifiée, sans indiquer d'où vient la demande. */
function SafeImage({ url, className }: { url: string; className: string }) {
  const src = safeImageUrl(url);
  if (!src) return null;
  return <img key={src} src={src} alt="" referrerPolicy="no-referrer" className={className} />;
}

function FooterTime({ iso }: { iso: string }) {
  const t = useTranslations('NekoEmbed.preview');
  const format = useFormatter();
  const date = new Date(iso);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (date.toDateString() === new Date().toDateString()) {
    return t('today', { time: format.dateTime(date, { timeStyle: 'short', timeZone }) });
  }
  return format.dateTime(date, { dateStyle: 'short', timeStyle: 'short', timeZone });
}

export default function EmbedPreview({ card }: { card: Card }) {
  const t = useTranslations('NekoEmbed.preview');
  const has = (s: string) => s.trim() !== '';
  const fields = card.fields.filter((f) => has(f.name) || has(f.value));
  const hasEmbed =
    [card.title, card.description, card.author, card.footer, card.timestamp].some(has) ||
    fields.length > 0 ||
    safeImageUrl(card.image) !== null ||
    safeImageUrl(card.thumbnail) !== null;

  return (
    <div className="flex gap-3 rounded-xl border border-white/10 bg-[#313338] p-4 text-[#dbdee1] sm:gap-4">
      <div
        aria-hidden
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 font-bold text-white"
      >
        N
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 text-[15px] font-semibold text-[#f2f3f5]">
          Neko
          <span className="ml-1.5 rounded bg-[#5865f2] px-1.5 py-px align-middle text-[10px] font-bold text-white">
            APP
          </span>
        </div>

        {has(card.content) && (
          <div className="text-[15px] leading-snug">
            <DiscordText text={card.content} />
          </div>
        )}
        {!hasEmbed && !has(card.content) && (
          <p className="text-sm text-[#949ba4] italic">{t('empty')}</p>
        )}

        {hasEmbed && (
          <div
            className="mt-2 max-w-[520px] rounded border-l-4 border-[#1e1f22] bg-[#2b2d31] py-3 pr-4 pl-3 text-sm leading-snug"
            style={card.color ? { borderLeftColor: card.color } : undefined}
          >
            <div className="flex gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                {has(card.author) && (
                  <div className="flex items-center gap-2 font-semibold text-[#f2f3f5]">
                    <SafeImage url={card.authorIcon} className="h-6 w-6 rounded-full object-cover" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{card.author.trim()}</span>
                  </div>
                )}
                {has(card.title) && (
                  <div className="text-base font-semibold text-[#f2f3f5]">
                    <DiscordText text={card.title} inline />
                  </div>
                )}
                {has(card.description) && <DiscordText text={card.description} />}
                {fields.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {fields.map((f, i) => (
                      <div
                        key={i}
                        className={cn('min-w-[84px] flex-1', f.inline ? 'basis-[30%]' : 'basis-full')}
                      >
                        <div className="mb-0.5 font-semibold text-[#f2f3f5]">
                          <DiscordText text={f.name} inline />
                        </div>
                        <DiscordText text={f.value} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <SafeImage
                url={card.thumbnail}
                className="h-16 w-16 shrink-0 rounded object-cover sm:h-20 sm:w-20"
              />
            </div>
            <SafeImage url={card.image} className="mt-3 max-h-80 max-w-full rounded" />
            {(has(card.footer) || card.timestamp) && (
              <div className="mt-2 flex items-center gap-2 text-xs text-[#b5bac1]">
                {has(card.footer) && (
                  <SafeImage url={card.footerIcon} className="h-5 w-5 rounded-full object-cover" />
                )}
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {card.footer.trim()}
                  {has(card.footer) && card.timestamp && ' • '}
                  {card.timestamp && <FooterTime iso={card.timestamp} />}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
