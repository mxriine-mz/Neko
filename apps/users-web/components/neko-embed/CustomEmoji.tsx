'use client';

/* eslint-disable @next/next/no-img-element */
import { useState } from 'react';
import { emojiImageUrl } from '@/lib/discord-markdown';

/** Emoji de serveur en image ; à défaut (supprimé, identifiant douteux), son nom. */
export default function CustomEmoji({
  id,
  name,
  animated,
  className,
}: {
  id: string;
  name: string;
  animated: boolean;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = emojiImageUrl(id, animated);
  if (!src || failed) {
    return <span className="rounded bg-white/10 px-1 text-[0.85em]">:{name}:</span>;
  }
  return (
    <img
      src={src}
      alt={`:${name}:`}
      loading="lazy"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
