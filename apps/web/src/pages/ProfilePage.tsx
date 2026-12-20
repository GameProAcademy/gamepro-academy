import { useState, type FormEvent } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Field,
  PageHeader,
  ProgressBar,
  Spinner,
  StatTile,
  cx,
} from '../components/ui';
import { HudLabel } from '../components/vgl/TacticalBackdrop';
import { CertificateDownload } from '../components/cert/CertificateDownload';
import { useAuth } from '../lib/auth';
import { db } from '../lib/supabase';
import { useLessonTitles, useLibrary } from '../lib/useLibrary';
import { CardSkeletons, ContinueCard, SectionHeader } from '../components/lms/LibraryParts';
import { CompletedList } from './HomePage';
import { HUD, weaponIcon } from '../lib/cs2/assets';
import {
  BADGES,
  fetchGamification,
  fetchLeaderboard,
  fetchMyCertificates,
  levelOf,
  type BadgeId,
} from '../lib/gamification';

/** Decorative CS2 icon per achievement (registry assets, aria-hidden). */
const BADGE_ICON: Record<BadgeId, string> = {
  first_lesson: weaponIcon('deagle'),
  ten_lessons: weaponIcon('ak47'),
  first_quiz: weaponIcon('flashbang'),
  perfect_quiz: HUD.headshot,
  first_course: weaponIcon('awp'),
  three_courses: weaponIcon('m4a1_silencer'),
  certified: HUD.bomb,
  regular: HUD.timer,
};

export function ProfilePage() {
  const { t } = useTranslation();
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const profile = useQuery({
    queryKey: ['profile', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await db()
        .from('profiles')
        .select('display_name')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      return (data as { display_name: string | null } | null)?.display_name ?? '';
    },
  });

  if (loading) return null;
  if (!session) return <Navigate to="/login?next=/profile" replace />;
  if (profile.isLoading) return <Spinner label={t('loading')} />;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow={t('vgl.profile_eyebrow')}
        title={profile.data?.trim() || t('profile_title')}
        subtitle={session.user.email ?? undefined}
        map="de_ancient"
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-8">
          <Progression />
          <MyLearning />
          <Certificates />
        </div>
        <div className="space-y-6">
          <GameProIdCard userId={session.user.id} />
          <NameForm userId={session.user.id} initial={profile.data ?? ''} />
          <Leaderboard />
        </div>
      </div>
    </div>
  );
}

/** In-progress and completed courses, from the same library rows as the home page. */
function MyLearning() {
  const { t, i18n } = useTranslation();
  const { catalog, library, states } = useLibrary();
  const byId = new Map((catalog.data ?? []).map((c) => [c.id, c]));
  const rows = (library.data ?? []).filter((e) => byId.has(e.course_id));
  const inProgress = rows.filter((e) => states.get(e.course_id) === 'in_progress');
  const completed = rows.filter((e) => states.get(e.course_id) === 'completed');
  const titles = useLessonTitles(
    inProgress.map((e) => e.next_lesson_id).filter((x): x is string => Boolean(x)),
  );
  if (catalog.isLoading || library.isLoading) return <CardSkeletons count={2} />;
  return (
    <>
      <section aria-label={t('lms.continue_title')} data-profile-in-progress>
        <SectionHeader title={t('lms.stat_in_progress')} count={inProgress.length} />
        {inProgress.length === 0 ? (
          <p className="text-sm text-muted-fg">
            {t('lms.my_courses_empty')}{' '}
            <Link to="/courses" className="text-lime-brand hover:underline">
              {t('lms.explore_cta')}
            </Link>
          </p>
        ) : (
          <div className="grid gap-3">
            {inProgress.map((e, i) => {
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
        )}
      </section>
      {completed.length > 0 ? (
        <CompletedList entries={completed} byId={byId} lang={i18n.language} />
      ) : null}
    </>
  );
}

/** O GamePro ID público (6 caracteres): o mesmo em todas as plataformas GamePro. */
function GameProIdCard({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const id = useQuery({
    queryKey: ['gamepro-id', userId],
    queryFn: async () => {
      const { data, error } = await db().rpc('my_gamepro_id');
      if (error) throw error;
      return typeof data === 'string' && /^[A-Za-z0-9]{6}$/.test(data) ? data : null;
    },
  });
  const value = id.data;
  return (
    <Card data-gamepro-id-card>
      <HudLabel>{t('gpid_title')}</HudLabel>
      {value ? (
        <div className="mt-3 flex items-center gap-3">
          <code
            className="font-mono text-2xl font-bold tracking-[0.12em] text-lime-brand"
            data-gamepro-id
          >
            {value}
          </code>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void navigator.clipboard?.writeText(value).then(() => setCopied(true));
            }}
          >
            {copied ? t('gpid_copied') : t('gpid_copy')}
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-fg">
          {id.isLoading ? t('loading') : t('gpid_missing')}
        </p>
      )}
      <p className="mt-3 text-sm text-muted-fg">{t('gpid_hint')}</p>
    </Card>
  );
}

function NameForm({ userId, initial }: { userId: string; initial: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [name, setName] = useState(initial);
  const [saved, setSaved] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error } = await db()
      .from('profiles')
      .update({ display_name: name.trim().slice(0, 80) || null })
      .eq('id', userId);
    setSaved(!error);
    void qc.invalidateQueries({ queryKey: ['profile', userId] });
  }
  return (
    <Card>
      <h2 className="mb-5 font-display text-lg font-bold uppercase tracking-tight">
        {t('lms.personal_info')}
      </h2>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Field
          label={t('display_name')}
          maxLength={80}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
        />
        <Button type="submit">{saved ? t('saved') : t('save')}</Button>
      </form>
    </Card>
  );
}

function Progression() {
  const { t } = useTranslation();
  const g = useQuery({ queryKey: ['gamification'], queryFn: fetchGamification });
  if (g.isLoading) return <Spinner label={t('loading')} />;
  if (g.isError || !g.data) return <p className="text-sm text-danger">{t('error_generic')}</p>;
  const { xp, facts, badges } = g.data;
  const lv = levelOf(xp);
  return (
    <Card data-gamification>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <HudLabel>{t('gam_title')}</HudLabel>
          <p className="mt-2 font-display text-3xl font-bold uppercase tracking-tight">
            {t('gam_level', { level: lv.level })}
          </p>
        </div>
        <p className="font-display text-3xl font-bold tabular-nums text-lime-brand">
          {xp} <span className="text-base text-muted-fg">XP</span>
        </p>
      </div>
      <div className="mt-4">
        <ProgressBar
          percent={lv.percent}
          label={
            lv.next === null
              ? t('gam_max_level')
              : t('gam_next', { xp: lv.next - xp, level: lv.level + 1 })
          }
        />
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <StatTile label={t('gam_lessons')} value={facts.lessons} icon={weaponIcon('ak47')} />
        <StatTile
          label={t('gam_quizzes')}
          value={facts.quizzes_passed}
          icon={weaponIcon('flashbang')}
        />
        <StatTile label={t('gam_courses')} value={facts.courses} icon={weaponIcon('awp')} />
      </div>
      <h3 className="hud-label mt-6 mb-3 text-white">{t('gam_badges')}</h3>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BADGES.map((b) => {
          const on = badges[b];
          return (
            <li
              key={b}
              data-badge={b}
              data-earned={on}
              className={cx(
                'relative flex flex-col items-center gap-2 rounded-lg border p-3 text-center',
                on ? 'border-lime-brand/40 bg-lime-brand/10' : 'border-line opacity-60',
              )}
            >
              <img
                src={BADGE_ICON[b]}
                alt=""
                aria-hidden
                className={cx('h-8 w-auto invert', !on && 'opacity-40')}
              />
              <p className="text-xs font-semibold">{t(`badge_${b}`)}</p>
              <p className="text-[11px] leading-snug text-muted-fg">{t(`badge_${b}_desc`)}</p>
              {!on ? (
                <Lock
                  className="absolute top-2 right-2 h-3 w-3 text-muted-fg"
                  aria-label={t('gam_locked')}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Leaderboard() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { session } = useAuth();
  const g = useQuery({ queryKey: ['gamification'], queryFn: fetchGamification });
  const board = useQuery({ queryKey: ['leaderboard'], queryFn: () => fetchLeaderboard(10) });
  const toggle = useMutation({
    mutationFn: async (value: boolean) => {
      const { error } = await db()
        .from('profiles')
        .update({ leaderboard_opt_in: value })
        .eq('id', session?.user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['gamification'] });
      void qc.invalidateQueries({ queryKey: ['leaderboard'] });
    },
  });
  return (
    <Card data-leaderboard>
      <HudLabel>{t('gam_leaderboard')}</HudLabel>
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 accent-[var(--color-lime-brand)]"
          checked={Boolean(g.data?.leaderboard_opt_in)}
          disabled={!g.data || toggle.isPending}
          onChange={(e) => toggle.mutate(e.target.checked)}
        />
        <span>
          {t('gam_optin')}
          <span className="mt-1 block text-xs text-muted-fg">{t('gam_optin_hint')}</span>
        </span>
      </label>
      {board.data && board.data.length > 0 ? (
        <ol className="mt-4 space-y-1.5">
          {board.data.map((r) => (
            <li
              key={`${r.rank}-${r.display_name}`}
              className={cx(
                'flex items-center gap-3 rounded-md border px-3 py-2 text-sm',
                r.is_me ? 'border-lime-brand/40 bg-lime-brand/10' : 'border-line/60',
              )}
            >
              <span className="w-6 font-mono text-xs text-lime-brand">#{r.rank}</span>
              <span className="flex-1 truncate">{r.display_name}</span>
              {r.is_me ? <Badge tone="lime">{t('gam_you')}</Badge> : null}
              <span className="font-mono text-xs tabular-nums">{r.xp} XP</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-4 text-sm text-muted-fg">{t('gam_rank_empty')}</p>
      )}
    </Card>
  );
}

function Certificates() {
  const { t, i18n } = useTranslation();
  const certs = useQuery({ queryKey: ['my-certificates'], queryFn: fetchMyCertificates });
  return (
    <Card data-certificates>
      <HudLabel>{t('my_certificates')}</HudLabel>
      {certs.isLoading ? (
        <Spinner label={t('loading')} />
      ) : !certs.data?.length ? (
        <p className="mt-3 text-sm text-muted-fg">{t('no_certificates')}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {certs.data.map((c) => (
            <li
              key={c.verification_code}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-line/70 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.course_title}</p>
                <p className="font-mono text-xs text-muted-fg">
                  {new Date(c.issued_at).toLocaleDateString(i18n.language)} ·{' '}
                  <Link
                    to={`/verify/${c.verification_code}`}
                    className="text-lime-brand hover:underline"
                  >
                    {c.verification_code}
                  </Link>
                </p>
              </div>
              {c.revoked_at ? (
                <Badge tone="danger">{t('verify_revoked')}</Badge>
              ) : (
                <CertificateDownload code={c.verification_code} variant="outline" />
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
