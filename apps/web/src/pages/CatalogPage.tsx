import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import { INPUT, PageHeader, Select, cx } from '../components/ui';
import { Crosshair } from '../components/vgl/TacticalBackdrop';
import { pick } from '../lib/catalog';
import { categoryName, courseCategoryIds, fetchCategories, type CourseState } from '../lib/library';
import { useLibrary } from '../lib/useLibrary';
import { CardSkeletons, LIBRARY_GRID, LibraryCourseCard } from '../components/lms/LibraryParts';
import { LoadError } from './HomePage';

const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
const STATUSES = ['all', 'in_progress', 'not_started', 'completed'] as const;
type StatusFilter = (typeof STATUSES)[number];

/**
 * Library / catalogue. `mine` lists only the courses the student has started (Premier "Library");
 * otherwise every published course (open access: every verified account can take any course).
 * All filters live in the URL so a filtered view can be shared or restored with Back.
 */
export function CatalogPage({ mine = false }: { mine?: boolean }) {
  const { t, i18n } = useTranslation();
  const { session, catalog, library, entries, states } = useLibrary();
  const categories = useQuery({ queryKey: ['categories'], queryFn: fetchCategories });
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const level = params.get('level') ?? '';
  const category = params.get('category') ?? '';
  const rawStatus = params.get('status') ?? 'all';
  const status: StatusFilter = (STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as StatusFilter)
    : 'all';

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value && value !== 'all') next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  const usedCategories = useMemo(() => {
    const used = new Set((catalog.data ?? []).flatMap(courseCategoryIds));
    return (categories.data ?? []).filter((c) => used.has(c.id));
  }, [catalog.data, categories.data]);

  const base = useMemo(
    () =>
      (catalog.data ?? []).filter(
        (c) => !mine || (states.get(c.id) ?? 'not_started') !== 'not_started',
      ),
    [catalog.data, mine, states],
  );

  const list = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase(i18n.language);
    return base.filter((c) => {
      if (level && c.level !== level) return false;
      if (category && !courseCategoryIds(c).includes(category)) return false;
      const st: CourseState = states.get(c.id) ?? 'not_started';
      if (status !== 'all' && st !== status) return false;
      if (!needle) return true;
      const tr = pick(c.course_translations, i18n.language);
      return `${tr?.title ?? ''} ${tr?.description ?? ''}`
        .toLocaleLowerCase(i18n.language)
        .includes(needle);
    });
  }, [base, q, level, category, status, states, i18n.language]);

  const counts = useMemo(() => {
    const m: Record<StatusFilter, number> = {
      all: base.length,
      in_progress: 0,
      not_started: 0,
      completed: 0,
    };
    for (const c of base) m[states.get(c.id) ?? 'not_started']++;
    return m;
  }, [base, states]);

  const filtered = Boolean(q || level || category || status !== 'all');
  const statusOptions = mine ? STATUSES.filter((s) => s !== 'not_started') : STATUSES;

  return (
    <div>
      <PageHeader
        eyebrow="GamePro Academy"
        title={mine ? t('lms.my_courses_title') : t('lms.explore_title')}
        subtitle={mine ? undefined : t('lms.explore_sub')}
        map={mine ? 'de_ancient' : 'de_mirage'}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative block flex-1 lg:max-w-md">
            <span className="sr-only">{t('search_placeholder')}</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-fg"
              aria-hidden="true"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => set('q', e.target.value)}
              placeholder={t('search_placeholder')}
              aria-label={t('search_placeholder')}
              className={`${INPUT} min-h-11 bg-ink/70 pl-9`}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {usedCategories.length > 0 ? (
              <Select
                aria-label={t('lms.filter_category')}
                value={category}
                onChange={(e) => set('category', e.target.value)}
                className="min-h-11 w-auto! max-w-[16rem]"
              >
                <option value="">
                  {t('lms.filter_category')}: {t('lms.filter_all')}
                </option>
                {usedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {categoryName(c, i18n.language)}
                  </option>
                ))}
              </Select>
            ) : null}
            <Select
              aria-label={t('filter_level')}
              value={level}
              onChange={(e) => set('level', e.target.value)}
              className="min-h-11 w-auto!"
            >
              <option value="">
                {t('filter_level')}: {t('lms.filter_all')}
              </option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t(`level_${l}`)}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {session ? (
          <div
            role="group"
            aria-label={t('filter_status')}
            className="mt-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
          >
            {statusOptions.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => set('status', s)}
                data-status-filter={s}
                className={cx(
                  'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm transition-colors',
                  status === s
                    ? 'border-lime-brand bg-lime-brand text-ink'
                    : 'border-line bg-ink/60 text-white/80 hover:border-lime-brand/60',
                )}
              >
                {s === 'all' ? t('lms.filter_all') : t(`lms.state_${s}`)}
                <span
                  className={cx(
                    'font-mono text-[11px] tabular-nums',
                    status === s ? 'text-ink/70' : 'text-muted-fg',
                  )}
                >
                  {library.isLoading ? '…' : counts[s]}
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </PageHeader>

      <div className="mb-4 flex min-h-6 items-center justify-between gap-3">
        <p className="font-mono text-xs text-muted-fg" aria-live="polite">
          {catalog.isSuccess ? t('lms.results_count', { count: list.length }) : null}
        </p>
        {filtered ? (
          <button
            type="button"
            onClick={() => setParams({}, { replace: true })}
            className="inline-flex items-center gap-1 text-sm text-lime-brand hover:underline"
          >
            <X className="h-4 w-4" aria-hidden="true" /> {t('lms.clear_filters')}
          </button>
        ) : null}
      </div>

      {catalog.isLoading || (session && library.isLoading) ? (
        <CardSkeletons count={10} />
      ) : catalog.isError ? (
        <LoadError onRetry={() => void catalog.refetch()} />
      ) : list.length === 0 ? (
        <div className="surface-panel flex flex-col items-center gap-3 rounded-xl border border-dashed border-line px-6 py-14 text-center">
          <Crosshair className="h-6 w-6 text-lime-brand" />
          <p className="text-sm text-muted-fg">
            {base.length === 0
              ? mine
                ? t('lms.my_courses_empty')
                : t('lms.no_courses_available')
              : t('no_results')}
          </p>
          {mine && base.length === 0 ? (
            <Link to="/courses" className="text-sm text-lime-brand hover:underline">
              {t('lms.explore_cta')}
            </Link>
          ) : null}
        </div>
      ) : (
        <div className={LIBRARY_GRID}>
          {list.map((c, i) => (
            <LibraryCourseCard
              key={c.id}
              course={c}
              entry={entries.get(c.id)}
              state={session ? states.get(c.id) : undefined}
              index={i}
            />
          ))}
        </div>
      )}
    </div>
  );
}
