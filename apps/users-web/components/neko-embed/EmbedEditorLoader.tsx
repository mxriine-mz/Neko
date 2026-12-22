'use client';

import dynamic from 'next/dynamic';

/** Les cartes vivent dans le navigateur : le serveur n'a rien à rendre. */
const EmbedEditor = dynamic(() => import('@/components/neko-embed/EmbedEditor'), {
  ssr: false,
  loading: () => <div className="h-96 animate-pulse rounded-xl bg-white/5" />,
});

export default function EmbedEditorLoader() {
  return <EmbedEditor />;
}
