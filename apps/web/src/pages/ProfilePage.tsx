import { useEffect, useState } from 'react';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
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
import { GAMEPRO_ID_ISSUER } from '../lib/gameproId';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { PassCard } from '../components/GameProPass';
import { useLessonTitles, useLibrary } from '../lib/useLibrary';
import { CardSkeletons, ContinueCard, SectionHeader } from '../components/lms/LibraryParts';
import { CompletedList } from './HomePage';
import { weaponIcon } from '../lib/cs2/assets';
import { BADGE_ICON } from '../components/achievements/badgeIcons';
import {
  BADGES,
  fetchGamification,
  fetchLeaderboard,
  fetchMyCertificates,
  levelOf,
} from '../lib/gamification';

export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const gameproId = useGameproId(userId);
  const profile = useQuery({
    queryKey: ['profile', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await db()
        .from('profiles')
        .select('display_name, country')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      const row = data as { display_name: string | null; country: string | null } | null;
      return { name: row?.display_name?.trim() ?? '', country: row?.country ?? null };
    },
  });

  if (loading) return null;
  if (!session) return <Navigate to="/login?next=/profile" replace />;
  if (profile.isLoading) return <Spinner label={t('loading')} />;

  // O nome é sempre o do GamePro ID (cadastro); a claim `name` do login cobre quem ainda não tem perfil sincronizado.
  const meta = session.user.user_metadata as { name?: unknown } | undefined;
  const name = profile.data?.name || (typeof meta?.name === 'string' ? meta.name.trim() : '');

  return (
    <div>
      <PageHeader
        eyebrow={t('vgl.profile_eyebrow')}
        title={name || t('profile_title')}
        subtitle={session.user.email ?? undefined}
        map="de_ancient"
        leading={
          <div className="flex flex-col items-center gap-2">
            <ProfileAvatar gameproId={gameproId.data} name={name} alt={t('profile_photo_alt')} />
            <a
              href={`${GAMEPRO_ID_ISSUER}/account?lang=${encodeURIComponent(i18n.language)}#foto`}
              data-change-photo
              className="inline-flex min-h-8 items-center rounded-md border border-line bg-ink/60 px-3 text-xs font-semibold text-white/85 transition hover:border-lime-brand hover:text-lime-brand"
            >
              {t('change_photo')}
            </a>
          </div>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-8">
          <Progression />
          <MyLearning />
          <Certificates />
        </div>
        <div className="space-y-6">
          <PassCard userId={session.user.id} />
          <GameProIdCard userId={session.user.id} />
          <AccountInfoCard
            name={name}
            email={session.user.email ?? ''}
            country={profile.data?.country ?? null}
          />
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

function useGameproId(userId: string | undefined) {
  return useQuery({
    queryKey: ['gamepro-id', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await db().rpc('my_gamepro_id');
      if (error) throw error;
      return typeof data === 'string' && /^[A-Za-z0-9]{6}$/.test(data) ? data : null;
    },
  });
}

/** O GamePro ID público (6 caracteres): o mesmo em todas as plataformas GamePro. */
function GameProIdCard({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const id = useGameproId(userId);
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

/** Nome do país no idioma da tela, com a bandeira (ex.: "🇧🇷 Brasil"). */
function countryLabel(code: string | null, lang: string): string | null {
  if (!code || !/^[A-Z]{2}$/.test(code)) return null;
  const flag = String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
  let label = code;
  try {
    label = new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    /* navegador sem Intl.DisplayNames: fica o código */
  }
  return `${flag} ${label}`;
}

/**
 * Dados da conta: tudo vem do GamePro ID e se altera lá (nome, e-mail, país, senha e verificação em
 * duas etapas). Aqui só aparecem, com o atalho para "Senha e segurança" no GamePro ID.
 */
function AccountInfoCard({
  name,
  email,
  country,
}: {
  name: string;
  email: string;
  country: string | null;
}) {
  const { t, i18n } = useTranslation();
  const lang = encodeURIComponent(i18n.language);
  // Nome, país e o resto do cadastro ficam em "Minha conta"; senha e duas etapas em "Segurança".
  const account = `${GAMEPRO_ID_ISSUER}/account?lang=${lang}`;
  const security = `${GAMEPRO_ID_ISSUER}/account/security?lang=${lang}`;
  const row = (label: string, value: string, attr: string) => (
    <div className="border-b border-line/60 py-3 last:border-b-0" {...{ [attr]: '' }}>
      <dt className="text-xs uppercase tracking-wider text-muted-fg">{label}</dt>
      <dd className="mt-1 break-words text-white">{value}</dd>
    </div>
  );
  return (
    <Card data-account-info>
      <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-tight">
        {t('lms.personal_info')}
      </h2>
      <dl>
        {row(t('acct_full_name'), name || '—', 'data-account-name')}
        {row(t('acct_email'), email || '—', 'data-account-email')}
        {row(
          t('acct_country'),
          countryLabel(country, i18n.language) ?? '—',
          'data-account-country',
        )}
      </dl>
      <p className="mt-3 text-xs text-muted-fg">{t('acct_managed_hint')}</p>

      <div className="mt-5">
        <a
          href={account}
          target="_blank"
          rel="noopener"
          className="flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-line bg-ink px-4 text-sm font-medium shadow-sm transition-colors hover:bg-slate-panel hover:text-white"
          data-account-security
        >
          <KeyRound className="size-4" aria-hidden="true" />
          {t('acct_security_button')}
        </a>
      </div>

      <div className="mt-5 rounded-md border border-line/60 p-3" data-account-2fa>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-muted-fg" aria-hidden="true" />
            <span className="text-sm font-medium text-white">{t('acct_2fa_title')}</span>
          </div>
          <a
            href={security}
            target="_blank"
            rel="noopener"
            className="shrink-0 text-sm font-medium text-lime-brand hover:underline"
            data-account-2fa-activate
          >
            {t('acct_2fa_action')}
          </a>
        </div>
        <p className="mt-2 text-xs text-muted-fg">{t('acct_2fa_hint')}</p>
      </div>
    </Card>
  );
}

function Progression() {
  const { t } = useTranslation();
  const location = useLocation();
  const g = useQuery({ queryKey: ['gamification'], queryFn: fetchGamification });
  // "Ver conquistas" (popup de conquista) abre /profile#conquistas: rola até a lista.
  useEffect(() => {
    if (g.data && location.hash === '#conquistas') {
      document.getElementById('conquistas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [g.data, location.hash]);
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
      <h3 id="conquistas" className="hud-label mt-6 mb-3 scroll-mt-24 text-white">
        {t('gam_badges')}
      </h3>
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
