import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import Container from '@/components/ui/Container';
import GradientText from '@/components/ui/GradientText';
import LocaleSwitcher from '@/components/ui/LocaleSwitcher';
import EmbedEditorLoader from '@/components/neko-embed/EmbedEditorLoader';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'NekoEmbed' });
  return { title: `${t('title')} · Neko`, robots: { index: false, follow: false } };
}

/**
 * Outil non lié depuis le menu. Barre propre à la page : la Navbar du site lit
 * la session, or cette page n'a besoin ni de connexion ni de serveur.
 */
export default async function NekoEmbedPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('NekoEmbed');

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-zinc-950 via-blue-950/20 to-zinc-950">
      <nav className="sticky top-0 z-30 border-b border-white/5 bg-zinc-950/70 backdrop-blur">
        <div className="flex items-center justify-between px-6 py-4 sm:px-8 lg:px-12">
          <Link href="/" className="text-xl font-bold tracking-tight">
            <GradientText>Neko</GradientText>
          </Link>
          <LocaleSwitcher />
        </div>
      </nav>
      <main className="flex-1 py-8 sm:py-10">
        <Container className="space-y-6">
          <header className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('title')}</h1>
            <p className="max-w-2xl text-sm text-zinc-400">{t('subtitle')}</p>
          </header>
          <EmbedEditorLoader />
        </Container>
      </main>
    </div>
  );
}
