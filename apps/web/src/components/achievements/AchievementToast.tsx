/**
 * "Conquista desbloqueada" — popup estilo jogo (CS2) no meio da borda direita da tela.
 *
 * Toda vez que o XP/conquistas do aluno são recarregados (aula concluída, quiz aprovado, certificado,
 * voltar para a aba), compara com o último estado visto neste navegador. Cada conquista nova vira um
 * popup: entra devagar pela direita, mostra o ícone, o nome, o XP subindo até o valor atual e a barra
 * do nível enchendo; botão "Ver conquistas". Na primeira visita só guarda o estado (não mostra
 * conquistas antigas). Sem movimento para quem pede menos movimento (prefers-reduced-motion).
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import {
  BADGES,
  fetchGamification,
  levelOf,
  type BadgeId,
  type Gamification,
} from '../../lib/gamification';
import { BADGE_ICON } from './badgeIcons';

interface Unlock {
  badge: BadgeId;
  fromXp: number;
  toXp: number;
}

const SHOW_MS = 9000;
const storeKey = (userId: string) => `gp.academy.achievements.${userId}`;

function readSeen(userId: string): { badges: BadgeId[]; xp: number } | null {
  try {
    const raw = window.localStorage.getItem(storeKey(userId));
    if (!raw) return null;
    const v = JSON.parse(raw) as { badges?: unknown; xp?: unknown };
    const badges = Array.isArray(v.badges)
      ? v.badges.filter((b): b is BadgeId => BADGES.includes(b as BadgeId))
      : [];
    return { badges, xp: typeof v.xp === 'number' ? v.xp : 0 };
  } catch {
    return null;
  }
}

function writeSeen(userId: string, badges: BadgeId[], xp: number) {
  try {
    window.localStorage.setItem(storeKey(userId), JSON.stringify({ badges, xp }));
  } catch {
    /* navegador sem armazenamento: o popup só não lembra o que já mostrou */
  }
}

function reducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Vigia as conquistas do aluno logado e mostra um popup por conquista nova. */
export function AchievementWatcher({ userId }: { userId: string }) {
  const qc = useQueryClient();
  // Mantém os dados de XP/conquistas atualizados (também ao voltar para a aba).
  useQuery({
    queryKey: ['gamification'],
    queryFn: fetchGamification,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });
  const [queue, setQueue] = useState<Unlock[]>([]);

  useEffect(() => {
    const check = (data: Gamification | undefined) => {
      if (!data) return;
      const earned = BADGES.filter((b) => data.badges[b]);
      const seen = readSeen(userId);
      writeSeen(userId, earned, data.xp);
      if (!seen) return; // primeira vez neste navegador: só guarda
      const fresh = earned.filter((b) => !seen.badges.includes(b));
      if (!fresh.length) return;
      setQueue((q) => [
        ...q,
        ...fresh.map((badge, i) => ({
          badge,
          // XP sobe do valor visto até o atual no primeiro popup; os seguintes já começam no atual.
          fromXp: i === 0 ? Math.min(seen.xp, data.xp) : data.xp,
          toXp: data.xp,
        })),
      ]);
    };
    // Qualquer tela que recarregue ['gamification'] (aula, quiz, certificado, perfil) dispara a checagem.
    return qc.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.query.queryKey[0] === 'gamification') {
        check(event.query.state.data as Gamification | undefined);
      }
    });
  }, [qc, userId]);

  const current = queue[0];
  if (!current) return null;
  return (
    <AchievementToast
      key={`${current.badge}-${queue.length}`}
      unlock={current}
      onDone={() => setQueue((q) => q.slice(1))}
    />
  );
}

export function AchievementToast({ unlock, onDone }: { unlock: Unlock; onDone: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const still = reducedMotion();
  const [xp, setXp] = useState(still ? unlock.toXp : unlock.fromXp);
  const [leaving, setLeaving] = useState(false);
  const raf = useRef<number | null>(null);

  // Números do XP subindo (ease-out), depois de o painel terminar de entrar.
  useEffect(() => {
    if (still || unlock.toXp === unlock.fromXp) return;
    const start = performance.now() + 900;
    const dur = 1600;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / dur));
      const eased = 1 - Math.pow(1 - p, 3);
      setXp(Math.round(unlock.fromXp + (unlock.toXp - unlock.fromXp) * eased));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [still, unlock.fromXp, unlock.toXp]);

  const close = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(onDone, still ? 0 : 450);
  };
  useEffect(() => {
    const id = window.setTimeout(close, SHOW_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lv = levelOf(xp);
  const gain = unlock.toXp - unlock.fromXp;
  return (
    <div
      role="status"
      aria-live="polite"
      data-achievement-toast={unlock.badge}
      className={`ach-toast fixed right-4 top-1/2 z-[60] w-[min(360px,calc(100vw-2rem))] ${leaving ? 'ach-out' : 'ach-in'}`}
    >
      <div className="ach-frame relative overflow-hidden rounded-xl border border-lime-brand/50 bg-ink/95 p-4 shadow-[0_0_40px_rgba(163,230,53,0.25)] backdrop-blur">
        <span className="ach-corner ach-tl" aria-hidden="true" />
        <span className="ach-corner ach-br" aria-hidden="true" />
        <span className="ach-scan" aria-hidden="true" />
        <button
          type="button"
          onClick={close}
          aria-label={t('ach_close')}
          className="absolute top-2 right-2 rounded p-1 text-muted-fg hover:text-white"
        >
          <X className="size-4" />
        </button>

        <p className="hud-label ach-kicker text-lime-brand">{t('ach_unlocked')}</p>
        <div className="mt-3 flex items-center gap-4">
          <div className="ach-emblem relative grid size-16 shrink-0 place-items-center">
            <span className="ach-ring" aria-hidden="true" />
            <img
              src={BADGE_ICON[unlock.badge]}
              alt=""
              aria-hidden
              className="relative h-9 w-auto invert"
            />
          </div>
          <div className="min-w-0">
            <p className="ach-title font-display text-xl font-bold uppercase leading-tight tracking-tight text-white">
              {t(`badge_${unlock.badge}`)}
            </p>
            <p className="mt-1 text-xs leading-snug text-muted-fg">
              {t(`badge_${unlock.badge}_desc`)}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-end justify-between">
            <span className="hud-label text-white">{t('gam_level', { level: lv.level })}</span>
            <span
              className="font-display text-lg font-bold tabular-nums text-lime-brand"
              data-achievement-xp
            >
              {xp} <span className="text-xs text-muted-fg">XP</span>
              {gain > 0 ? (
                <span className="ach-gain ml-2 text-xs text-lime-brand">+{gain}</span>
              ) : null}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-panel" aria-hidden="true">
            <div
              className="ach-bar h-full rounded-full bg-lime-brand"
              style={{ width: `${lv.percent}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-muted-fg">
            {lv.next === null
              ? t('gam_max_level')
              : t('gam_next', { xp: lv.next - xp, level: lv.level + 1 })}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            close();
            navigate('/profile#conquistas');
          }}
          className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-md bg-lime-brand px-4 text-sm font-semibold text-ink hover:bg-lime-brand/90"
        >
          {t('ach_view')}
        </button>
      </div>
    </div>
  );
}
