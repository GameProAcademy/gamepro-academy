import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  PlayCircle,
} from 'lucide-react';
import type { Locale } from '@gamepro/shared';
import { pick, type CourseSummary } from '../../lib/catalog';
import { coverUrl } from '../../lib/uploads';
import { mapArt, mapEmblem, mapForKey } from '../../lib/cs2/assets';
import type { CourseState, LibraryEntry } from '../../lib/library';
import { Flag } from '../LanguageSelector';
import { cx } from '../ui';

/**
 * Loads the image only when it comes within ~1 card of the viewport (also horizontally inside a
 * rail). Native lazy loading prefetches up to a few thousand pixels away, which on a home page with
 * several rails means dozens of covers nobody looks at.
 */
function NearViewportImg({
  src,
  sizes,
  className,
}: {
  src: string;
  sizes?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (near || !ref.current) return;
    const io = new IntersectionObserver(
      (items) => {
        if (items.some((i) => i.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: '240px' },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return near ? (
    <img
      src={src}
      alt=""
      decoding="async"
      width={1000}
      height={1300}
      sizes={sizes}
      className={cx('h-full w-full object-cover', className)}
    />
  ) : (
    <div ref={ref} className="h-full w-full bg-graphite" aria-hidden="true" />
  );
}

/** Course cover (portrait poster from the catalogue) or, when missing, the course's map art. */
export function CourseCover({
  course,
  className,
  sizes,
  eager,
}: {
  course: Pick<CourseSummary, 'slug' | 'cover_path'>;
  className?: string;
  sizes?: string;
  eager?: boolean;
}) {
  const src = coverUrl(course.cover_path);
  if (src) {
    return eager ? (
      <img
        src={src}
        alt=""
        decoding="async"
        width={1000}
        height={1300}
        sizes={sizes}
        className={cx('h-full w-full object-cover', className)}
      />
    ) : (
      <NearViewportImg src={src} sizes={sizes} className={className} />
    );
  }
  const map = mapForKey(course.slug);
  return (
    <div className={cx('relative h-full w-full', className)}>
      <img
        src={mapArt(map)}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        width={960}
        height={540}
        className="h-full w-full object-cover opacity-70"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-graphite via-transparent to-transparent" />
      <img
        src={mapEmblem(map)}
        alt=""
        width={40}
        height={40}
        loading="lazy"
        className="absolute bottom-2 left-2 h-9 w-9 drop-shadow"
      />
    </div>
  );
}

export function StateChip({ state }: { state: CourseState }) {
  const { t } = useTranslation();
  const tone = {
    not_started: 'border-white/15 bg-ink/80 text-white/80',
    in_progress: 'border-lime-brand/40 bg-ink/85 text-lime-brand',
    completed: 'border-lime-brand bg-lime-brand text-ink',
  }[state];
  const Icon = { not_started: CircleDashed, in_progress: PlayCircle, completed: CheckCircle2 }[
    state
  ];
  return (
    <span
      data-course-state={state}
      className={cx(
        'inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] backdrop-blur',
        tone,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {t(`lms.state_${state}`)}
    </span>
  );
}

/** Thin progress bar with an accessible name; the visible label is optional. */
export function Meter({
  percent,
  label,
  className,
}: {
  percent: number;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-label={label}
      className={cx('h-1.5 overflow-hidden rounded-full bg-white/10', className)}
    >
      <div
        className="h-full rounded-full bg-lime-brand transition-[width] duration-500 ease-out"
        style={{ width: `${Math.max(0, Math.min(100, percent))}%` }}
      />
    </div>
  );
}

function courseTotals(course: CourseSummary) {
  return {
    modules: course.modules.length,
    lessons: course.modules.reduce((n, m) => n + m.lessons.length, 0),
  };
}

/**
 * Library card (poster). Every number comes from the catalogue or the student's library row;
 * the call to action opens the course (resume happens from the course page or the continue rail).
 */
export function LibraryCourseCard({
  course,
  entry,
  state,
  index = 0,
  href,
}: {
  course: CourseSummary;
  entry?: LibraryEntry;
  state?: CourseState;
  index?: number;
  /** Destination; defaults to the course page. Home rails open the lesson to resume instead. */
  href?: string;
}) {
  const { t, i18n } = useTranslation();
  const tr = pick(course.course_translations, i18n.language);
  const native = course.course_translations.some((c) => c.locale === i18n.language);
  const { modules, lessons } = courseTotals(course);
  const cta =
    state === 'completed'
      ? t('lms.review')
      : state === 'in_progress'
        ? t('lms.continue_cta')
        : t('lms.start');

  return (
    <Link
      to={href ?? `/courses/${course.slug}`}
      data-course-card={course.slug}
      style={{ '--vgl-i': Math.min(index, 8) } as React.CSSProperties}
      className="group vgl-rise flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-graphite/70 transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-lime-brand/50 hover:shadow-[0_14px_40px_-18px_color-mix(in_oklab,var(--color-lime-brand)_45%,transparent)] focus-visible:border-lime-brand motion-reduce:hover:translate-y-0"
    >
      <div className="relative aspect-[10/13] overflow-hidden bg-ink">
        <CourseCover
          course={course}
          sizes="(min-width:1536px) 18vw, (min-width:1024px) 23vw, (min-width:640px) 31vw, 48vw"
          className="transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/90 to-transparent" />
        {state ? (
          <div className="absolute top-2 left-2">
            <StateChip state={state} />
          </div>
        ) : null}
        {entry && state === 'in_progress' ? (
          <div className="absolute inset-x-2 bottom-2">
            <Meter
              percent={entry.percent}
              label={t('progress_label', { percent: entry.percent })}
            />
          </div>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="line-clamp-2 font-display text-[15px] font-bold leading-snug tracking-tight text-white sm:text-base">
          {tr?.title}
        </h3>
        {tr?.description ? (
          <div className="hidden sm:block">
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-fg">
              {tr.description}
            </p>
          </div>
        ) : null}
        {!native ? (
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-warning">
            {t('available_in')}:
            {course.course_translations.map((c) => (
              <Flag key={c.locale} locale={c.locale as Locale} />
            ))}
          </p>
        ) : null}
        <p className="mt-auto pt-3 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-fg">
          {t('modules_count', { count: modules })} · {t('lessons_count', { count: lessons })}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/60 pt-3">
          {entry && state !== 'not_started' ? (
            <span className="font-mono text-[11px] tabular-nums text-white/70">
              {entry.percent}%
            </span>
          ) : course.level ? (
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/60">
              {t(`level_${course.level}`)}
            </span>
          ) : (
            <span />
          )}
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-lime-brand group-hover:underline">
            {state === 'completed' && entry?.certificate_code ? (
              <Award className="h-4 w-4" aria-hidden="true" />
            ) : null}
            {cta}
          </span>
        </div>
      </div>
    </Link>
  );
}

/** "Continue learning" card: real next lesson, real counts, ordered by recent activity. */
export function ContinueCard({
  course,
  entry,
  nextTitle,
  index = 0,
}: {
  course: CourseSummary;
  entry: LibraryEntry;
  nextTitle?: string;
  index?: number;
}) {
  const { t, i18n } = useTranslation();
  const tr = pick(course.course_translations, i18n.language);
  const href = entry.next_lesson_id
    ? `/learn/${course.slug}/${entry.next_lesson_id}`
    : `/learn/${course.slug}`;
  return (
    <article
      data-continue-card={course.slug}
      style={{ '--vgl-i': index } as React.CSSProperties}
      className="vgl-rise group relative flex gap-4 overflow-hidden rounded-[var(--radius-card)] border border-line bg-graphite/80 p-3 transition-colors hover:border-lime-brand/50 sm:p-4"
    >
      <div className="relative w-20 shrink-0 overflow-hidden rounded-lg bg-ink sm:w-24">
        <div className="aspect-[10/13]">
          <CourseCover course={course} sizes="96px" />
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="line-clamp-2 font-display text-base font-bold leading-snug tracking-tight">
          <Link to={href} className="after:absolute after:inset-0 focus-visible:outline-none">
            {tr?.title}
          </Link>
        </h3>
        {nextTitle ? (
          <p className="mt-1 line-clamp-1 text-sm text-muted-fg">
            <span className="text-white/50">{t('lms.next_lesson_label')}:</span> {nextTitle}
          </p>
        ) : null}
        <div className="mt-auto pt-3">
          <Meter percent={entry.percent} label={t('progress_label', { percent: entry.percent })} />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] tabular-nums text-muted-fg">
              {entry.percent}% ·{' '}
              {t('lms.lessons_done', { done: entry.completed_lessons, total: entry.total_lessons })}
            </span>
            <span className="relative inline-flex min-h-9 items-center gap-1 rounded-md bg-lime-brand px-3 text-sm font-semibold text-ink transition group-hover:brightness-110">
              <PlayCircle className="h-4 w-4" aria-hidden="true" />
              {t('lms.continue_cta')}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function SectionHeader({
  title,
  action,
  count,
}: {
  title: string;
  action?: ReactNode;
  count?: number;
}) {
  if (!title && !action) return null;
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h2 className="flex items-baseline gap-2 font-display text-xl font-bold uppercase tracking-tight">
        {title}
        {count !== undefined ? (
          <span className="font-mono text-xs font-normal text-muted-fg tabular-nums">{count}</span>
        ) : null}
      </h2>
      {action}
    </div>
  );
}

export function CardSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 2xl:grid-cols-5">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-[var(--radius-card)] border border-line">
          <div className="lms-skeleton aspect-[10/13] rounded-none" />
          <div className="space-y-2 p-4">
            <div className="lms-skeleton h-4 w-4/5" />
            <div className="lms-skeleton h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export const LIBRARY_GRID =
  'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 2xl:grid-cols-5';

/** Where a home card goes: the lesson the student stopped at, or the course's first lesson. */
export function resumeHref(course: Pick<CourseSummary, 'slug'>, entry?: LibraryEntry): string {
  return entry?.next_lesson_id
    ? `/learn/${course.slug}/${entry.next_lesson_id}`
    : `/learn/${course.slug}`;
}

/**
 * Horizontal course rail with previous/next arrows (Netflix-style). The left arrow is disabled at
 * the first card and the right one at the last; arrows scroll by about one viewport of cards.
 * Touch and trackpad scrolling work natively (scroll-snap).
 */
export function CourseRail({
  title,
  action,
  children,
  railId,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  railId: string;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, children]);

  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * Math.max(200, el.clientWidth * 0.85), behavior: 'smooth' });
  };

  const arrow =
    'absolute top-[38%] z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-ink/90 text-white shadow-lg backdrop-blur transition hover:border-lime-brand hover:text-lime-brand disabled:pointer-events-none disabled:opacity-0 sm:flex';

  return (
    <section aria-label={title} data-rail={railId} className="relative">
      <SectionHeader title={title} action={action} />
      <div className="relative">
        <button
          type="button"
          className={cx(arrow, '-left-3')}
          onClick={() => go(-1)}
          disabled={!edges.left}
          aria-label={t('lms.rail_prev')}
          aria-controls={`rail-${railId}`}
          data-rail-prev
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div
          id={`rail-${railId}`}
          ref={ref}
          onScroll={measure}
          className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-1 pb-2 [scrollbar-width:none] sm:gap-4 [&::-webkit-scrollbar]:hidden"
        >
          {children}
        </div>
        <button
          type="button"
          className={cx(arrow, '-right-3')}
          onClick={() => go(1)}
          disabled={!edges.right}
          aria-label={t('lms.rail_next')}
          aria-controls={`rail-${railId}`}
          data-rail-next
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

/** Fixed-width slot for a card inside a rail. */
export function RailItem({ children }: { children: ReactNode }) {
  return <div className="w-[158px] shrink-0 snap-start sm:w-[190px] lg:w-[214px]">{children}</div>;
}
