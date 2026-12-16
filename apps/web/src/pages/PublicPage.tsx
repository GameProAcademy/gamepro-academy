import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PageBlocks } from '../components/blocks/PageBlocks';
import { Spinner } from '../components/ui';
import { fetchPublishedPage } from '../lib/pages';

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
