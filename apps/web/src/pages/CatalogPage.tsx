import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CourseCard } from '../components/CourseCard';
import { Spinner } from '../components/ui';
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

  const select = 'min-h-11 rounded-lg border border-white/10 bg-graphite px-3 text-sm';

  return (
    <div>
      <h1 className="text-2xl font-bold">{t('all_courses')}</h1>
      <div className="mt-5 flex flex-wrap gap-3">
        <input
          type="search"
          value={q}
          onChange={(e) =>
            setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })
          }
          placeholder={t('search_placeholder')}
          aria-label={t('search_placeholder')}
          className="min-h-11 flex-1 rounded-lg border border-white/10 bg-graphite px-3 text-sm outline-none focus:border-lime-brand sm:max-w-sm"
        />
        <select
          aria-label={t('filter_level')}
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className={select}
        >
          <option value="">
            {t('filter_level')}: {t('filter_all')}
          </option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {t(`level_${l}`)}
            </option>
          ))}
        </select>
        {session && (
          <select
            aria-label={t('filter_status')}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={select}
          >
            <option value="">
              {t('filter_status')}: {t('filter_all')}
            </option>
            <option value="in_progress">{t('in_progress')}</option>
            <option value="completed">{t('completed')}</option>
            <option value="not_started">{t('filter_not_started')}</option>
          </select>
        )}
      </div>
      {catalog.isLoading ? (
        <Spinner label={t('loading')} />
      ) : list.length === 0 ? (
        <p className="mt-10 text-white/60">
          {catalog.data?.length ? t('no_results') : t('empty_courses')}
        </p>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((c) => (
            <CourseCard key={c.id} course={c} percent={pct.get(c.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
