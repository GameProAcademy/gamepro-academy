import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CourseCard } from '../components/CourseCard';
import { INPUT, PageHeader, Select, Spinner } from '../components/ui';
import { Crosshair } from '../components/vgl/TacticalBackdrop';
import { useAuth } from '../lib/auth';
import { fetchCatalog, fetchMyEnrollments, pick } from '../lib/catalog';

const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;

export function CatalogPage() {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [level, setLevel] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog });
  const mine = useQuery({
    queryKey: ['my-enrollments', session?.user.id],
    queryFn: fetchMyEnrollments,
    enabled: Boolean(session),
  });

  const pct = useMemo(
    () => new Map((mine.data ?? []).map((e) => [e.course_id, e.percent])),
    [mine.data],
  );

  const list = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase(i18n.language);
    return (catalog.data ?? []).filter((c) => {
      if (level && c.level !== level) return false;
      const p = pct.get(c.id);
      if (status === 'in_progress' && !(p !== undefined && p < 100)) return false;
      if (status === 'completed' && p !== 100) return false;
      if (status === 'not_started' && p !== undefined) return false;
      if (!needle) return true;
      const tr = pick(c.course_translations, i18n.language) ?? c.course_translations[0];
      return `${tr?.title ?? ''} ${tr?.description ?? ''}`
        .toLocaleLowerCase(i18n.language)
        .includes(needle);
    });
  }, [catalog.data, q, level, status, pct, i18n.language]);

  return (
    <div>
      <PageHeader
        eyebrow="GamePro Academy"
        title={t('all_courses')}
        subtitle={
          catalog.data ? t('vgl.catalog_subtitle', { count: catalog.data.length }) : undefined
        }
        map="de_mirage"
      >
        <div className="flex flex-wrap gap-3">
          <input
            type="search"
            value={q}
            onChange={(e) =>
              setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })
            }
            placeholder={t('search_placeholder')}
            aria-label={t('search_placeholder')}
            className={`${INPUT} flex-1 bg-ink/70 sm:max-w-sm`}
          />
          <Select
            aria-label={t('filter_level')}
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="w-auto"
          >
            <option value="">
              {t('filter_level')}: {t('filter_all')}
            </option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {t(`level_${l}`)}
              </option>
            ))}
          </Select>
          {session && (
            <Select
              aria-label={t('filter_status')}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-auto"
            >
              <option value="">
                {t('filter_status')}: {t('filter_all')}
              </option>
              <option value="in_progress">{t('in_progress')}</option>
              <option value="completed">{t('completed')}</option>
              <option value="not_started">{t('filter_not_started')}</option>
            </Select>
          )}
        </div>
      </PageHeader>
      {catalog.isLoading ? (
        <Spinner label={t('loading')} />
      ) : list.length === 0 ? (
        <div className="surface-panel mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed border-line px-6 py-14 text-center">
          <Crosshair className="h-6 w-6 text-lime-brand" />
          <p className="text-sm text-muted-fg">
            {catalog.data?.length ? t('no_results') : t('empty_courses')}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((c) => (
            <CourseCard key={c.id} course={c} percent={pct.get(c.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
