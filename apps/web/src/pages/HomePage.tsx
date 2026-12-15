import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CourseCard } from '../components/CourseCard';
import { Spinner } from '../components/ui';
import { HudLabel, TacticalBackdrop } from '../components/vgl/TacticalBackdrop';
import { MapScene } from '../components/vgl/MapScene';
import { MAPS, mapEmblem, OPERATORS } from '../lib/cs2/assets';
import { useAuth } from '../lib/auth';
import { fetchCatalog, fetchMyEnrollments } from '../lib/catalog';

export function HomePage() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog });
  const mine = useQuery({
    queryKey: ['my-enrollments', session?.user.id],
    queryFn: fetchMyEnrollments,
    enabled: Boolean(session),
  });

  const courses = catalog.data ?? [];
  const byId = new Map(courses.map((c) => [c.id, c]));
  const myCourses = (mine.data ?? []).filter((e) => byId.has(e.course_id));
  const inProgress = myCourses.filter((e) => e.percent < 100);
  const done = myCourses.filter((e) => e.percent >= 100 && e.required_lessons > 0);
  const featured = courses.filter((c) => c.featured);

  return (
    <div className="space-y-14">
      {!session && (
        <section className="relative -mx-4 overflow-hidden border-y border-line px-4 py-16 sm:mx-0 sm:rounded-3xl sm:border sm:px-12 sm:py-24">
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
            className="pointer-events-none absolute right-0 bottom-24 hidden w-[46%] max-w-[760px] lg:block"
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
          <ul className="relative mt-14 grid gap-4 md:grid-cols-3">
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
      )}

      <section aria-label={t('map_pool')}>
        <HudLabel>{t('map_pool')}</HudLabel>
        <ul className="mt-4 grid grid-cols-5 gap-3 sm:grid-cols-10">
          {MAPS.map((m, i) => (
            <li
              key={m.id}
              style={{ '--vgl-i': i } as React.CSSProperties}
              className="vgl-rise vgl-lift surface-panel flex flex-col items-center gap-1.5 rounded-[var(--radius-card)] border border-line p-2"
            >
              <img
                src={mapEmblem(m.id)}
                alt=""
                width={56}
                height={56}
                loading="lazy"
                className="h-10 w-10 sm:h-12 sm:w-12"
              />
              <span className="hud-label text-[0.6rem] text-muted-fg">{m.name}</span>
            </li>
          ))}
        </ul>
      </section>

      {catalog.isLoading && <Spinner label={t('loading')} />}
      {catalog.isError && <p className="text-red-300">{t('error_generic')}</p>}

      {inProgress.length > 0 && (
        <Section title={t('continue_learning')}>
          {inProgress.map((e) => {
            const c = byId.get(e.course_id);
            return c ? <CourseCard key={c.id} course={c} percent={e.percent} /> : null;
          })}
        </Section>
      )}

      {featured.length > 0 && (
        <Section title={t('featured')}>
          {featured.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </Section>
      )}

      {done.length > 0 && (
        <Section title={t('completed')}>
          {done.map((e) => {
            const c = byId.get(e.course_id);
            return c ? <CourseCard key={c.id} course={c} percent={100} /> : null;
          })}
        </Section>
      )}

      {catalog.isSuccess && (
        <Section title={t('all_courses')}>
          {courses.length === 0 ? (
            <p className="text-white/60">{t('empty_courses')}</p>
          ) : (
            courses.map((c) => <CourseCard key={c.id} course={c} />)
          )}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-5 flex items-center gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <span className="h-px flex-1 bg-gradient-to-r from-line to-transparent" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {children}
      </div>
    </section>
  );
}
