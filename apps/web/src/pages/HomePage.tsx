import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Award, PlayCircle } from 'lucide-react';
import { HudLabel, TacticalBackdrop } from '../components/vgl/TacticalBackdrop';
import { MapScene } from '../components/vgl/MapScene';
import { OPERATORS } from '../lib/cs2/assets';
import { useAuth } from '../lib/auth';
import { db } from '../lib/supabase';
import { pick, type CourseSummary } from '../lib/catalog';
import { fetchGamification, levelOf } from '../lib/gamification';
import type { LibraryEntry } from '../lib/library';
import { useLessonTitles, useLibrary } from '../lib/useLibrary';
import {
  CardSkeletons,
  ContinueCard,
  CourseCover,
  LIBRARY_GRID,
  LibraryCourseCard,
  Meter,
  SectionHeader,
} from '../components/lms/LibraryParts';
import { Button } from '../components/ui';

export function HomePage() {
  const { session } = useAuth();
  return session ? <StudentHome /> : <PublicHome />;
}

/* ------------------------------------------------------------------------------------------- */
/* Signed-out: marketing hero + catalogue preview                                               */
/* ------------------------------------------------------------------------------------------- */
function PublicHome() {
  const { t } = useTranslation();
  const { catalog } = useLibrary();
  const courses = catalog.data ?? [];
  const featured = courses.filter((c) => c.featured);
  const preview = (featured.length >= 5 ? featured : courses).slice(0, 10);
  return (
    <div className="space-y-14">
      <section className="relative -mx-4 overflow-hidden border-y border-line px-4 py-14 sm:mx-0 sm:rounded-3xl sm:border sm:px-12 sm:py-20">
        <MapScene map="de_mirage" strength={0.5} />
        <TacticalBackdrop intensity={0.8} />
        <img
          src={OPERATORS.large}
          srcSet={`${OPERATORS.small} 505w, ${OPERATORS.large} 1010w`}
          sizes="(min-width: 1024px) 46vw, 0px"
          width={OPERATORS.width}
          height={OPERATORS.height}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="pointer-events-none absolute right-0 bottom-28 hidden w-[42%] max-w-[700px] lg:block"
        />
        <div className="relative max-w-3xl vgl-rise">
          <HudLabel>{t('hero_eyebrow')}</HudLabel>
          <h1 className="mt-4 text-4xl leading-[1.05] font-bold sm:text-6xl">
            <span className="text-gradient-primary">{t('hero_title')}</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-fg">{t('hero_subtitle')}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              to="/register"
              className="inline-flex min-h-12 items-center rounded-lg bg-lime-brand px-6 font-semibold text-ink shadow-glow transition hover:bg-lime-brand-hover"
            >
              {t('nav_signup')}
            </Link>
            <Link
              to="/courses"
              className="inline-flex min-h-12 items-center rounded-lg border border-line-strong bg-ink/60 px-6 font-semibold backdrop-blur transition hover:border-lime-brand hover:text-lime-brand"
            >
              {t('cta_browse')}
            </Link>
          </div>
        </div>
        <ul className="relative mt-12 grid gap-4 md:grid-cols-3">
          {(
            [
              ['pillar_tactics', 'pillar_tactics_body', 'border-t-side-ct'],
              ['pillar_aim', 'pillar_aim_body', 'border-t-lime-brand'],
              ['pillar_mind', 'pillar_mind_body', 'border-t-side-t'],
            ] as const
          ).map(([title, body, accent], i) => (
            <li
              key={title}
              style={{ '--vgl-i': i } as React.CSSProperties}
              className={`vgl-rise surface-panel rounded-[var(--radius-card)] border border-line border-t-2 ${accent} p-5`}
            >
              <h2 className="font-semibold">{t(title)}</h2>
              <p className="mt-1 text-sm text-muted-fg">{t(body)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label={t('lms.explore_title')}>
        <SectionHeader
          title={t('lms.explore_title')}
          count={courses.length || undefined}
          action={
            <Link
              to="/courses"
              className="inline-flex items-center gap-1 text-sm text-lime-brand hover:underline"
            >
              {t('lms.explore_more')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          }
        />
        {catalog.isLoading ? (
          <CardSkeletons count={5} />
        ) : catalog.isError ? (
          <LoadError onRetry={() => void catalog.refetch()} />
        ) : preview.length === 0 ? (
          <p className="text-muted-fg">{t('lms.no_courses_available')}</p>
        ) : (
          <div className={LIBRARY_GRID}>
            {preview.map((c, i) => (
              <LibraryCourseCard key={c.id} course={c} index={i} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------- */
/* Signed-in: student library (Premier library + Momentum "welcome back")                      */
/* ------------------------------------------------------------------------------------------- */
function StudentHome() {
  const { t, i18n } = useTranslation();
  const { session, catalog, library, states } = useLibrary();
  const profile = useQuery({
    queryKey: ['profile', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data, error } = await db()
        .from('profiles')
        .select('display_name')
        .eq('id', session?.user.id)
        .maybeSingle();
      if (error) throw error;
      return (data as { display_name: string | null } | null)?.display_name ?? '';
    },
  });
  const gam = useQuery({ queryKey: ['gamification'], queryFn: fetchGamification });

  const courses = catalog.data ?? [];
  const byId = new Map(courses.map((c) => [c.id, c]));
  const rows = (library.data ?? []).filter((e) => byId.has(e.course_id));
  const inProgress = rows.filter((e) => states.get(e.course_id) === 'in_progress');
  const completed = rows
    .filter((e) => states.get(e.course_id) === 'completed')
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
  const started = rows.filter((e) => states.get(e.course_id) !== 'not_started');
  const notStarted = courses.filter((c) => states.get(c.id) === 'not_started');
  const recommended = [
    ...notStarted.filter((c) => c.featured),
    ...notStarted.filter((c) => !c.featured),
  ].slice(0, 10);
  const overall = started.length
    ? Math.round(started.reduce((n, e) => n + e.percent, 0) / started.length)
    : 0;
  const resume = inProgress[0];
  const titles = useLessonTitles(
    inProgress.map((e) => e.next_lesson_id).filter((x): x is string => Boolean(x)),
  );
  const name = profile.data?.trim() || session?.user.email?.split('@')[0] || '';
  const lv = gam.data ? levelOf(gam.data.xp) : null;
  const loading = catalog.isLoading || library.isLoading;

  return (
    <div className="space-y-12">
      <section
        data-library-hero
        className="relative overflow-hidden rounded-2xl border border-line/70 bg-graphite/60 px-5 py-7 sm:px-8 sm:py-9"
      >
        <MapScene map="de_ancient" strength={0.35} />
        <div
          className="grid-backdrop pointer-events-none absolute inset-0 opacity-20"
          aria-hidden
        />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="min-w-0 vgl-rise">
            <HudLabel>GamePro Academy</HudLabel>
            <h1 className="mt-2 font-display text-2xl font-bold uppercase tracking-tight sm:text-4xl">
              {name ? t('lms.welcome_back', { name }) : t('lms.welcome_back_generic')}
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted-fg sm:text-base">
              {started.length ? t('lms.welcome_sub') : t('lms.welcome_new_sub')}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {resume ? (
                <Link
                  to={
                    resume.next_lesson_id
                      ? `/learn/${byId.get(resume.course_id)?.slug}/${resume.next_lesson_id}`
                      : `/learn/${byId.get(resume.course_id)?.slug}`
                  }
                  data-resume
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-lime-brand px-5 text-sm font-semibold text-ink shadow-glow transition hover:brightness-110"
                >
                  <PlayCircle className="h-4 w-4" aria-hidden="true" /> {t('lms.resume_cta')}
                </Link>
              ) : (
                <Link
                  to="/courses"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-lime-brand px-5 text-sm font-semibold text-ink shadow-glow transition hover:brightness-110"
                >
                  {t('lms.explore_cta')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
              {lv ? (
                <Link
                  to="/profile"
                  className="inline-flex min-h-11 items-center gap-3 rounded-lg border border-line bg-ink/60 px-3 text-sm backdrop-blur hover:border-lime-brand/60"
                >
                  <span className="font-display font-bold uppercase text-lime-brand">
                    {t('lms.level_short', { level: lv.level })}
                  </span>
                  <span className="w-20">
                    <Meter percent={lv.percent} label={t('gam_title')} />
                  </span>
                  <span className="font-mono text-xs tabular-nums text-muted-fg">
                    {gam.data?.xp} XP
                  </span>
                </Link>
              ) : null}
            </div>
          </div>
          <dl className="relative grid grid-cols-2 gap-2 sm:grid-cols-4 lg:w-[520px]">
            {(
              [
                ['lms.stat_available', courses.length],
                ['lms.stat_in_progress', inProgress.length],
                ['lms.stat_completed', completed.length],
                ['lms.stat_overall', `${overall}%`],
              ] as const
            ).map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-line/70 bg-ink/60 px-3 py-3 backdrop-blur"
              >
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-fg">
                  {t(label)}
                </dt>
                <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-white">
                  {loading ? '—' : value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {catalog.isError || library.isError ? (
        <LoadError
          onRetry={() => {
            void catalog.refetch();
            void library.refetch();
          }}
        />
      ) : null}

      {inProgress.length > 0 ? (
        <section aria-label={t('lms.continue_title')} data-section="continue">
          <SectionHeader title={t('lms.continue_title')} count={inProgress.length} />
          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {inProgress.slice(0, 6).map((e, i) => {
              const c = byId.get(e.course_id);
              return c ? (
                <ContinueCard
                  key={e.course_id}
                  course={c}
                  entry={e}
                  index={i}
                  nextTitle={e.next_lesson_id ? titles.data?.get(e.next_lesson_id) : undefined}
                />
              ) : null;
            })}
          </div>
        </section>
      ) : null}

      <section aria-label={t('lms.my_courses_title')} data-section="my-courses">
        <SectionHeader
          title={t('lms.my_courses_title')}
          count={started.length}
          action={
            started.length > 0 ? (
              <Link to="/my-courses" className="text-sm text-lime-brand hover:underline">
                {t('lms.explore_more')}
              </Link>
            ) : undefined
          }
        />
        {loading ? (
          <CardSkeletons count={4} />
        ) : started.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line px-5 py-8">
            <p className="text-muted-fg">{t('lms.my_courses_empty')}</p>
            <Link
              to="/courses"
              className="inline-flex min-h-10 items-center gap-1 rounded-md border border-line px-4 text-sm hover:border-lime-brand hover:text-lime-brand"
            >
              {t('lms.explore_cta')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className={LIBRARY_GRID}>
            {started.slice(0, 10).map((e, i) => {
              const c = byId.get(e.course_id);
              return c ? (
                <LibraryCourseCard
                  key={c.id}
                  course={c}
                  entry={e}
                  state={states.get(c.id)}
                  index={i}
                />
              ) : null;
            })}
          </div>
        )}
      </section>

      {completed.length > 0 ? (
        <CompletedList entries={completed} byId={byId} lang={i18n.language} />
      ) : null}

      {recommended.length > 0 ? (
        <section aria-label={t('lms.explore_title')} data-section="explore">
          <SectionHeader
            title={t('lms.explore_title')}
            action={
              <Link
                to="/courses"
                className="inline-flex items-center gap-1 text-sm text-lime-brand hover:underline"
              >
                {t('lms.explore_more')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            }
          />
          <div className={LIBRARY_GRID}>
            {recommended.map((c, i) => (
              <LibraryCourseCard key={c.id} course={c} state="not_started" index={i} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function CompletedList({
  entries,
  byId,
  lang,
}: {
  entries: LibraryEntry[];
  byId: Map<string, CourseSummary>;
  lang: string;
}) {
  const { t } = useTranslation();
  return (
    <section aria-label={t('lms.completed_title')} data-section="completed">
      <SectionHeader title={t('lms.completed_title')} count={entries.length} />
      <ul className="grid gap-3 md:grid-cols-2">
        {entries.map((e) => {
          const c = byId.get(e.course_id);
          if (!c) return null;
          const tr = pick(c.course_translations, lang);
          return (
            <li
              key={e.course_id}
              className="flex items-center gap-4 rounded-xl border border-line bg-graphite/70 p-3"
            >
              <div className="w-14 shrink-0 overflow-hidden rounded-md">
                <div className="aspect-[10/13]">
                  <CourseCover course={c} sizes="56px" />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <Link
                  to={`/courses/${c.slug}`}
                  className="line-clamp-1 font-semibold hover:text-lime-brand"
                >
                  {tr?.title}
                </Link>
                {e.completed_at ? (
                  <p className="font-mono text-[11px] text-muted-fg">
                    {t('lms.completed_on', {
                      date: new Date(e.completed_at).toLocaleDateString(lang),
                    })}
                  </p>
                ) : null}
              </div>
              {e.certificate_code ? (
                <Link
                  to={`/courses/${c.slug}?tab=certificate`}
                  className="inline-flex min-h-10 items-center gap-1 rounded-md border border-lime-brand/40 px-3 text-xs font-semibold text-lime-brand hover:bg-lime-brand/10"
                >
                  <Award className="h-4 w-4" aria-hidden="true" /> {t('lms.view_certificate')}
                </Link>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm"
    >
      <span className="flex-1">{t('lms.error_load')}</span>
      <Button variant="outline" onClick={onRetry}>
        {t('lms.retry')}
      </Button>
    </div>
  );
}
