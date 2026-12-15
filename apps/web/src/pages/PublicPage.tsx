import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { pageDocument, type PageDocument } from '@gamepro/shared';
import { PageBlocks } from '../components/blocks/PageBlocks';
import { Spinner } from '../components/ui';
import { db } from '../lib/supabase';

interface Published {
  title: string;
  locale: string;
  document: PageDocument;
}

/** Published page in the visitor's language (fallback pt-BR). RLS only exposes published rows. */
async function fetchPublishedPage(slug: string, locale: string): Promise<Published | null> {
  const { data: page, error } = await db()
    .from('pages')
    .select('id, page_translations(locale, title, published_version_id)')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  if (!page) return null;
  const trs = (
    page as {
      page_translations: { locale: string; title: string; published_version_id: string | null }[];
    }
  ).page_translations.filter((t) => t.published_version_id);
  const tr =
    trs.find((t) => t.locale === locale) ?? trs.find((t) => t.locale === 'pt-BR') ?? trs[0];
  if (!tr?.published_version_id) return null;
  const { data: v, error: vErr } = await db()
    .from('page_versions')
    .select('document')
    .eq('id', tr.published_version_id)
    .maybeSingle();
  if (vErr) throw vErr;
  const parsed = pageDocument.safeParse((v as { document: unknown } | null)?.document);
  return parsed.success ? { title: tr.title, locale: tr.locale, document: parsed.data } : null;
}

export function PublicPage() {
  const { slug = '' } = useParams();
  const { t, i18n } = useTranslation();
  const q = useQuery({
    queryKey: ['public-page', slug, i18n.language],
    queryFn: () => fetchPublishedPage(slug, i18n.language),
  });
  if (q.isLoading) return <Spinner label={t('loading')} />;
  if (q.isError || !q.data) return <p className="text-muted-fg">{t('not_found')}</p>;
  return (
    <article lang={q.data.locale} data-public-page={slug}>
      <title>{`${q.data.title} — GamePro Academy`}</title>
      <PageBlocks blocks={q.data.document.blocks} lang={q.data.locale} />
    </article>
  );
}
