'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { parseBlocks, parseInline, type Block, type Inline } from '@/lib/discord-markdown';
import CustomEmoji from '@/components/neko-embed/CustomEmoji';
import { cn } from '@/lib/cn';

const mentionClass = 'rounded-[3px] bg-[#5865f2]/30 px-0.5 font-medium text-[#c9cdfb]';

function Spoiler({ children }: { children: React.ReactNode }) {
  const t = useTranslations('NekoEmbed.preview');
  const [shown, setShown] = useState(false);
  if (shown) return <span className="rounded bg-white/10 px-0.5">{children}</span>;
  return (
    <button
      type="button"
      onClick={() => setShown(true)}
      aria-label={t('spoiler')}
      className="cursor-pointer rounded bg-[#1e1f22] px-0.5 text-left"
    >
      <span aria-hidden className="invisible">
        {children}
      </span>
    </button>
  );
}

function Time({ seconds, style }: { seconds: number; style: string }) {
  const format = useFormatter();
  // Pas `useNow` : sur une page statique, il peut rendre l'heure du build.
  const [now] = useState(() => new Date());
  const date = new Date(seconds * 1000);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const text = {
    t: () => format.dateTime(date, { timeStyle: 'short', timeZone }),
    T: () => format.dateTime(date, { timeStyle: 'medium', timeZone }),
    d: () => format.dateTime(date, { dateStyle: 'short', timeZone }),
    D: () => format.dateTime(date, { dateStyle: 'long', timeZone }),
    f: () => format.dateTime(date, { dateStyle: 'long', timeStyle: 'short', timeZone }),
    F: () => format.dateTime(date, { dateStyle: 'full', timeStyle: 'short', timeZone }),
    R: () => format.relativeTime(date, now),
  }[style];
  return <span className="rounded-[3px] bg-white/10 px-0.5">{text?.()}</span>;
}

function InlineNode({ node }: { node: Exclude<Inline, string> }) {
  const t = useTranslations('NekoEmbed.preview');
  switch (node.type) {
    case 'code':
      return (
        <code className="rounded bg-[#1e1f22] px-1 py-px font-mono text-[0.85em]">{node.value}</code>
      );
    case 'link':
      return (
        <a
          href={node.href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="text-[#00a8fc] hover:underline"
        >
          <InlineText nodes={node.children} />
        </a>
      );
    case 'emoji':
      return (
        <CustomEmoji
          key={node.id}
          id={node.id}
          name={node.name}
          animated={node.animated}
          className="inline-block h-[1.375em] w-[1.375em] object-contain align-[-0.3em]"
        />
      );
    case 'mention':
      return <span className={mentionClass}>{t(`mention.${node.kind}`)}</span>;
    case 'time':
      return <Time seconds={node.seconds} style={node.style} />;
    case 'spoiler':
      return (
        <Spoiler>
          <InlineText nodes={node.children} />
        </Spoiler>
      );
    default: {
      const Tag = node.type;
      return (
        <Tag className={cn(node.type === 'strong' && 'font-bold')}>
          <InlineText nodes={node.children} />
        </Tag>
      );
    }
  }
}

function InlineText({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node, i) => (typeof node === 'string' ? node : <InlineNode key={i} node={node} />));
}

const HEADINGS = ['text-xl', 'text-lg', 'text-base'];

function BlockNode({ block }: { block: Block }) {
  switch (block.type) {
    case 'heading':
      return (
        <div className={cn('mt-2 mb-1 font-bold text-[#f2f3f5] first:mt-0', HEADINGS[block.level - 1])}>
          <InlineText nodes={block.children} />
        </div>
      );
    case 'small':
      return (
        <div className="text-xs text-[#949ba4]">
          <InlineText nodes={block.children} />
        </div>
      );
    case 'item':
      return (
        <div className="flex gap-2" style={{ paddingLeft: `${block.depth * 1.25 + 0.25}rem` }}>
          <span className="shrink-0">{block.marker}</span>
          <span className="min-w-0">
            <InlineText nodes={block.children} />
          </span>
        </div>
      );
    case 'quote':
      return (
        <blockquote className="my-0.5 border-l-4 border-[#4e5058] pl-3">
          <Blocks blocks={block.blocks} />
        </blockquote>
      );
    case 'pre':
      return (
        <pre className="my-1 overflow-x-auto rounded border border-[#1e1f22] bg-[#1e1f22]/70 p-2 font-mono text-[0.85em]">
          {block.value}
        </pre>
      );
    default:
      return (
        <div>
          <InlineText nodes={block.children} />
        </div>
      );
  }
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((block, i) => <BlockNode key={i} block={block} />);
}

/**
 * Texte rendu comme dans Discord. `inline` pour un titre ou un nom de champ, où
 * Discord n'interprète ni liste, ni citation, ni titre.
 */
export default function DiscordText({ text, inline = false }: { text: string; inline?: boolean }) {
  // Discord retire les espaces et sauts de ligne au bord de chaque texte.
  const source = text.trim();
  return (
    <div className="[overflow-wrap:anywhere] whitespace-pre-wrap">
      {inline ? <InlineText nodes={parseInline(source)} /> : <Blocks blocks={parseBlocks(source)} />}
    </div>
  );
}
