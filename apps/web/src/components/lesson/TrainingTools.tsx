import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ClipboardList,
  Copy,
  Download,
  Eraser,
  Hand,
  ListOrdered,
  Pause,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Table2,
  Timer,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { LessonBlock } from '@gamepro/shared';
import { cx } from '../ui';
import { useLocal } from './useLocal';

type Of<T extends LessonBlock['type']> = Extract<LessonBlock, { type: T }>;

const box = 'rounded-xl border border-line/70 bg-graphite/60 p-4 sm:p-5';
const btn =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-ink/40 px-3 text-sm font-medium text-white/90 transition hover:border-lime-brand/60 disabled:cursor-not-allowed disabled:opacity-40';
const primary =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-lime-brand px-4 text-sm font-semibold text-ink transition hover:brightness-110 disabled:opacity-40';

/** Saves a text or image the student made here to their device. */
function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** True once the element has been on screen (starts the chart animation). */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        setSeen(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

/* ------------------------------------------------------------------------------------- table */

export function TableBlock({ b }: { b: Of<'table'> }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line/70 bg-graphite/50">
      {b.title ? (
        <p className="hud-label border-b border-line/60 px-4 py-3 text-lime-brand">
          <Table2 className="mr-1 inline h-3.5 w-3.5" />
          {b.title}
        </p>
      ) : null}
      <table className="w-full text-left text-sm max-sm:block">
        <thead className="bg-ink/40 text-muted-fg max-sm:hidden">
          <tr>
            {b.head.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-2.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 max-sm:block">
          {b.rows.map((r, i) => (
            <tr key={i} className="align-top max-sm:block max-sm:px-4 max-sm:py-3">
              {r.map((c, j) => (
                <td
                  key={j}
                  data-label={b.head[j]}
                  className={cx(
                    'px-4 py-3 leading-relaxed max-sm:block max-sm:p-0',
                    j === 0
                      ? 'font-semibold text-white'
                      : 'text-white/85 max-sm:mt-1.5 max-sm:before:mr-2 max-sm:before:font-mono max-sm:before:text-[11px] max-sm:before:text-muted-fg max-sm:before:content-[attr(data-label)]',
                  )}
                >
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------------------------- chart */

const SERIES = ['var(--color-lime-brand)', 'var(--color-context)', 'var(--color-warning)'] as const;

export function ChartBlock({ b }: { b: Of<'chart'> }) {
  const { t, i18n } = useTranslation();
  const [ref, seen] = useSeen<HTMLDivElement>();
  const max = Math.max(...b.series.flatMap((s) => s.values), 1);
  const fmt = (v: number) => `${v.toLocaleString(i18n.language)}${b.unit ?? ''}`;
  return (
    <figure ref={ref} className={box}>
      <figcaption className="mb-4">
        <p className="hud-label text-context">
          <BarChart3 className="mr-1 inline h-3.5 w-3.5" />
          {b.illustrative ? t('tools.illustrative') : t('tools.data')}
        </p>
        <p className="mt-1.5 font-semibold text-white">{b.title}</p>
        {b.series.length > 1 ? (
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/80">
            {b.series.map((s, i) => (
              <li key={i} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES[i] }} />
                {s.name}
              </li>
            ))}
          </ul>
        ) : null}
      </figcaption>
      {b.kind === 'bar' ? (
        <ul className="space-y-3">
          {b.labels.map((l, i) => (
            <li key={i}>
              <p className="mb-1 text-sm text-white/85">{l}</p>
              {b.series.map((s, k) => (
                <div key={k} className="mb-1 flex items-center gap-2.5">
                  <div className="h-3.5 flex-1 overflow-hidden rounded bg-ink/60">
                    <div
                      className="h-full rounded transition-[width] duration-1000 ease-out"
                      style={{
                        width: seen ? `${((s.values[i] ?? 0) / max) * 100}%` : '0%',
                        background: SERIES[k],
                        transitionDelay: `${i * 90}ms`,
                      }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right font-mono text-xs tabular-nums text-white/90">
                    {fmt(s.values[i] ?? 0)}
                  </span>
                </div>
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <LineChart b={b} max={max} seen={seen} />
      )}
      {b.note ? <p className="mt-3 text-sm leading-relaxed text-white/80">{b.note}</p> : null}
      {b.source ? <p className="mt-2 text-[11px] text-muted-fg">{b.source}</p> : null}
    </figure>
  );
}

function LineChart({ b, max, seen }: { b: Of<'chart'>; max: number; seen: boolean }) {
  const W = 640;
  const H = 260;
  const pad = 16;
  const n = b.labels.length;
  const x = (i: number) => pad + (i * (W - pad * 2)) / (n - 1);
  const y = (v: number) => H - 34 - (v / max) * (H - 62);
  const every = Math.ceil(n / 6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={b.title}>
      {[0, 0.5, 1].map((g) => (
        <line
          key={g}
          x1={pad}
          x2={W - pad}
          y1={y(max * g)}
          y2={y(max * g)}
          stroke="var(--color-line)"
          strokeWidth="1"
        />
      ))}
      {b.series.map((s, k) => (
        <polyline
          key={k}
          points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
          fill="none"
          stroke={SERIES[k]}
          strokeWidth="4"
          strokeLinejoin="round"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset={seen ? 0 : 1}
          style={{ transition: `stroke-dashoffset 1800ms ease-out ${k * 350}ms` }}
        />
      ))}
      {b.labels.map((l, i) =>
        i % every === 0 || i === n - 1 ? (
          <text
            key={i}
            x={x(i)}
            y={H - 10}
            textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
            className="fill-[var(--color-muted-fg)] text-[17px] sm:text-[13px]"
          >
            {l}
          </text>
        ) : null,
      )}
    </svg>
  );
}

/* ------------------------------------------------------------------------------------- timer */

const KIND: Record<Of<'timer'>['phases'][number]['kind'], string> = {
  warmup: 'var(--color-side-t)',
  focus: 'var(--color-lime-brand)',
  play: 'var(--color-side-ct)',
  review: 'var(--color-context)',
  rest: 'var(--color-muted-fg)',
};
const mmss = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.max(0, Math.ceil(s % 60)) % 60).padStart(2, '0')}`;

export function TimerBlock({ b }: { b: Of<'timer'> }) {
  const { t } = useTranslation();
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(b.phases[0]?.seconds ?? 0);
  const [run, setRun] = useState(false);
  const [done, setDone] = useState(false);
  const end = useRef(0);
  const audio = useRef<AudioContext | null>(null);

  function beep(times: number) {
    const ctx = audio.current;
    if (!ctx) return;
    for (let k = 0; k < times; k++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const at = ctx.currentTime + k * 0.28;
      o.frequency.value = 660 + k * 110;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.18, at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + 0.25);
    }
  }

  function goTo(n: number, keepRunning: boolean) {
    const next = b.phases[n];
    if (!next) {
      setRun(false);
      setDone(true);
      setLeft(0);
      beep(3);
      return;
    }
    setI(n);
    setLeft(next.seconds);
    end.current = Date.now() + next.seconds * 1000;
    if (keepRunning) beep(2);
  }

  // Counts from the clock (not from ticks), so a background tab stays right.
  useEffect(() => {
    if (!run) return;
    const id = window.setInterval(() => {
      const rest = (end.current - Date.now()) / 1000;
      if (rest <= 0) goTo(i + 1, true);
      else setLeft(rest);
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, i]);
  useEffect(() => () => void audio.current?.close(), []);

  const cur = b.phases[i] ?? b.phases[0];
  if (!cur) return null;
  const total = b.phases.reduce((s, p) => s + p.seconds, 0);
  const frac = done ? 1 : 1 - left / cur.seconds;
  const R = 88;
  const C = 2 * Math.PI * R;
  return (
    <div className={box} data-tool="timer">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="hud-label text-lime-brand">
          <Timer className="mr-1 inline h-3.5 w-3.5" />
          {b.title}
        </p>
        <span className="font-mono text-xs text-muted-fg">
          {t('tools.total_min', { n: Math.round(total / 60) })}
        </span>
      </div>
      <div className="mt-4 grid items-center gap-6 sm:grid-cols-[220px_minmax(0,1fr)]">
        <div className="relative mx-auto h-[200px] w-[200px]">
          <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90" aria-hidden="true">
            <circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke="var(--color-line)"
              strokeWidth="10"
            />
            <circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke={KIND[cur.kind]}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - frac)}
              style={{ transition: 'stroke-dashoffset 300ms linear' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-mono text-4xl font-bold tabular-nums text-white" role="timer">
              {done ? '0:00' : mmss(left)}
            </span>
            <span className="mt-1 max-w-[140px] text-xs leading-tight text-white/75">
              {done ? t('tools.session_done') : cur.label}
            </span>
          </div>
        </div>
        <ol className="space-y-1.5">
          {b.phases.map((p, k) => (
            <li
              key={k}
              className={cx(
                'rounded-lg border px-3 py-2 text-sm transition',
                k === i && !done
                  ? 'border-lime-brand/50 bg-lime-brand/5 text-white'
                  : 'border-transparent text-white/60',
                (k < i || done) && 'opacity-50',
              )}
            >
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: KIND[p.kind] }}
                />
                <span className="min-w-0 flex-1 font-medium">{p.label}</span>
                <span className="font-mono text-xs tabular-nums">{mmss(p.seconds)}</span>
              </span>
              {p.hint && k === i && !done ? (
                <span className="mt-1 block pl-[18px] text-xs leading-relaxed text-white/75">
                  {p.hint}
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          className={primary}
          onClick={() => {
            audio.current ??= typeof AudioContext === 'undefined' ? null : new AudioContext();
            void audio.current?.resume();
            if (run) {
              setRun(false);
              return;
            }
            if (done) {
              setDone(false);
              goTo(0, false);
            } else end.current = Date.now() + left * 1000;
            setRun(true);
          }}
        >
          {run ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {run ? t('blocks.pause') : done ? t('blocks.again') : t('blocks.start')}
        </button>
        <button type="button" className={btn} disabled={done} onClick={() => goTo(i + 1, run)}>
          <SkipForward className="h-4 w-4" /> {t('tools.skip')}
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            setRun(false);
            setDone(false);
            goTo(0, false);
          }}
        >
          <RotateCcw className="h-4 w-4" /> {t('tools.reset')}
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------------------------- planner */

const PAINT: Record<Of<'planner'>['activities'][number]['color'], string> = {
  lime: 'var(--color-lime-brand)',
  teal: 'var(--color-context)',
  amber: 'var(--color-side-t)',
  violet: 'var(--color-side-ct)',
  red: 'var(--color-danger)',
  grey: 'var(--color-muted-fg)',
};
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export function PlannerBlock({ b }: { b: Of<'planner'> }) {
  const { t, i18n } = useTranslation();
  const size = b.slots.length * 7;
  /** One digit per cell: 0 = empty, n = activity n-1. */
  const [raw, setCells] = useLocal<number[]>(`gpa.tool.${b.id}`, []);
  const cells = Array.from({ length: size }, (_, i) => {
    const v = raw[i] ?? 0;
    return v <= b.activities.length ? v : 0;
  });
  const [brush, setBrush] = useState(1);
  const painting = useRef<number | null>(null);
  const paint = (i: number, v: number) => {
    if (cells[i] === v) return;
    const next = [...cells];
    next[i] = v;
    setCells(next);
  };
  const hours = (n: number) =>
    ((cells.filter((c) => c === n).length * b.slotMinutes) / 60).toLocaleString(i18n.language, {
      maximumFractionDigits: 1,
    });
  const used = cells.filter(Boolean).length;
  return (
    <div className={box} data-tool="planner">
      <p className="hud-label text-lime-brand">
        <CalendarDays className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      <p className="mt-2 text-sm text-white/75">{t('tools.planner_how')}</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t('tools.activities')}>
        {b.activities.map((a, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={brush === i + 1}
            onClick={() => setBrush(i + 1)}
            className={cx(btn, brush === i + 1 && 'border-lime-brand bg-lime-brand/10')}
          >
            <span className="h-3 w-3 rounded-sm" style={{ background: PAINT[a.color] }} />
            {a.label}
            <span className="font-mono text-xs text-muted-fg">{hours(i + 1)}h</span>
          </button>
        ))}
        <button
          type="button"
          aria-pressed={brush === 0}
          onClick={() => setBrush(0)}
          className={cx(btn, brush === 0 && 'border-lime-brand bg-lime-brand/10')}
        >
          <Eraser className="h-4 w-4" /> {t('tools.eraser')}
        </button>
      </div>
      {b.presets?.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-fg">{t('tools.templates')}</span>
          {b.presets.map((p, i) => (
            <button
              key={i}
              type="button"
              className="min-h-9 cursor-pointer rounded-md border border-dashed border-line-strong px-2.5 text-xs text-white/85 hover:border-lime-brand"
              onClick={() => setCells(p.rows.join('').split('').map(Number))}
            >
              {p.label}
            </button>
          ))}
        </div>
      ) : null}
      <div
        className="mt-4 grid select-none grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-1 sm:grid-cols-[64px_repeat(7,minmax(0,1fr))]"
        onPointerUp={() => (painting.current = null)}
        onPointerLeave={() => (painting.current = null)}
      >
        <span />
        {DAYS.map((d) => (
          <span key={d} className="pb-1 text-center font-mono text-[11px] uppercase text-muted-fg">
            {t(`tools.${d}`)}
          </span>
        ))}
        {b.slots.map((s, r) => (
          <div key={r} className="contents">
            <span className="flex items-center font-mono text-[11px] text-muted-fg">{s}</span>
            {DAYS.map((d, c) => {
              const i = r * 7 + c;
              const v = cells[i] ?? 0;
              const a = v ? b.activities[v - 1] : undefined;
              return (
                <button
                  key={d}
                  type="button"
                  aria-label={`${t(`tools.${d}`)} ${s}: ${a?.label ?? t('tools.empty')}`}
                  onPointerDown={(e) => {
                    const next = v === brush ? 0 : brush;
                    painting.current = next;
                    if (e.currentTarget.hasPointerCapture?.(e.pointerId))
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    paint(i, next);
                  }}
                  onPointerEnter={(e) => {
                    if (painting.current !== null && e.pointerType === 'mouse')
                      paint(i, painting.current);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      paint(i, v === brush ? 0 : brush);
                    }
                  }}
                  className="h-9 cursor-pointer rounded-md border border-line/70 bg-ink/50 transition hover:border-lime-brand/60"
                  style={a ? { background: PAINT[a.color], borderColor: 'transparent' } : undefined}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-white/85" aria-live="polite">
          {t('tools.week_total', {
            n: ((used * b.slotMinutes) / 60).toLocaleString(i18n.language, {
              maximumFractionDigits: 1,
            }),
          })}
        </p>
        <button type="button" className={btn} disabled={!used} onClick={() => setCells([])}>
          <Trash2 className="h-4 w-4" /> {t('tools.clear')}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* ------------------------------------------------------------------------------------- board */

interface Pt {
  x: number;
  y: number;
}
interface Frame {
  tokens: Pt[];
  arrows: [Pt, Pt][];
}
interface BoardState {
  frames: Frame[];
  note: string;
}
const TOKENS = 11; // 5 allies, 5 opponents, 1 objective
const startFrame = (): Frame => ({
  tokens: [
    ...[18, 34, 50, 66, 82].map((y) => ({ x: 14, y })),
    ...[18, 34, 50, 66, 82].map((y) => ({ x: 146, y })),
    { x: 80, y: 50 },
  ],
  arrows: [],
});

function Arena({ layout }: { layout: Of<'board'>['layout'] }) {
  const line = { stroke: '#3b4a5a', strokeWidth: 0.7, fill: 'none' } as const;
  if (layout === 'field')
    return (
      <g {...line}>
        <rect x="4" y="5" width="152" height="90" rx="3" />
        <line x1="80" y1="5" x2="80" y2="95" />
        <circle cx="80" cy="50" r="13" />
        <rect x="4" y="30" width="16" height="40" />
        <rect x="140" y="30" width="16" height="40" />
      </g>
    );
  if (layout === 'lanes')
    return (
      <g {...line}>
        <rect x="4" y="5" width="152" height="90" rx="3" />
        <path d="M12 88 V16 Q12 12 16 12 H148" strokeWidth="5" stroke="#1d2833" />
        <path d="M12 88 L148 12" strokeWidth="5" stroke="#1d2833" />
        <path d="M12 88 H144 Q148 88 148 84 V12" strokeWidth="5" stroke="#1d2833" />
        <circle cx="12" cy="88" r="6" />
        <circle cx="148" cy="12" r="6" />
      </g>
    );
  return (
    <g {...line}>
      <rect x="4" y="5" width="152" height="90" rx="3" />
      <g fill="#1d2833">
        <rect x="38" y="16" width="16" height="22" rx="1.5" />
        <rect x="38" y="60" width="16" height="24" rx="1.5" />
        <rect x="70" y="10" width="20" height="14" rx="1.5" />
        <rect x="70" y="76" width="20" height="14" rx="1.5" />
        <rect x="106" y="16" width="16" height="24" rx="1.5" />
        <rect x="106" y="62" width="16" height="22" rx="1.5" />
        <rect x="72" y="44" width="16" height="4" rx="1" />
        <rect x="72" y="52" width="16" height="4" rx="1" />
      </g>
    </g>
  );
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function BoardBlock({ b }: { b: Of<'board'> }) {
  const { t } = useTranslation();
  const [state, setState] = useLocal<BoardState>(`gpa.tool.${b.id}`, {
    frames: [startFrame()],
    note: '',
  });
  const [at, setAt] = useState(0);
  const [tool, setTool] = useState<'move' | 'arrow'>('move');
  const [drag, setDrag] = useState<{ token: number } | { from: Pt; to: Pt } | null>(null);
  const [anim, setAnim] = useState<Pt[] | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const raf = useRef(0);
  const cur = Math.min(at, state.frames.length - 1);
  const frame = state.frames[cur] ?? startFrame();
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const update = (f: Frame) =>
    setState({ ...state, frames: state.frames.map((x, i) => (i === cur ? f : x)) });
  const point = (e: RPointerEvent): Pt => {
    const r = svg.current?.getBoundingClientRect();
    if (!r?.width) return { x: 0, y: 0 };
    return {
      x: Math.round(clamp(((e.clientX - r.left) / r.width) * 160, 4, 156) * 10) / 10,
      y: Math.round(clamp(((e.clientY - r.top) / r.height) * 100, 5, 95) * 10) / 10,
    };
  };

  function play() {
    if (state.frames.length < 2) return;
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const seg = 1100;
    const tick = (now: number) => {
      const k = (now - t0) / seg;
      const i = Math.floor(k);
      const a = state.frames[i];
      const z = state.frames[i + 1];
      if (!a || !z) {
        setAnim(null);
        setAt(state.frames.length - 1);
        return;
      }
      const f = k - i;
      const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      setAt(i);
      setAnim(
        a.tokens.map((p, j) => {
          const q = z.tokens[j] ?? p;
          return { x: p.x + (q.x - p.x) * e, y: p.y + (q.y - p.y) * e };
        }),
      );
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }

  function exportPng() {
    const el = svg.current;
    if (!el) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 1600;
      c.height = 1000;
      const g = c.getContext('2d');
      if (!g) return;
      g.fillStyle = '#0b0f14';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((x) => x && download(`gamepro-${b.id}-${cur + 1}.png`, x), 'image/png');
    };
    const copy = el.cloneNode(true) as SVGSVGElement;
    copy.setAttribute('width', '1600');
    copy.setAttribute('height', '1000');
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  }

  const tokens = anim ?? frame.tokens;
  const live = drag && 'from' in drag ? drag : null;
  const arrow = (p: Pt, q: Pt, key: string | number) => (
    <line
      key={key}
      x1={p.x}
      y1={p.y}
      x2={q.x}
      y2={q.y}
      stroke="#f5d547"
      strokeWidth="1.1"
      strokeDasharray="3 1.6"
      markerEnd={`url(#ah-${b.id})`}
    />
  );
  return (
    <div className={box} data-tool="board">
      <p className="hud-label text-lime-brand">
        <PenLine className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={tool === 'move'}
          className={cx(btn, tool === 'move' && 'border-lime-brand bg-lime-brand/10')}
          onClick={() => setTool('move')}
        >
          <Hand className="h-4 w-4" /> {t('tools.move')}
        </button>
        <button
          type="button"
          aria-pressed={tool === 'arrow'}
          className={cx(btn, tool === 'arrow' && 'border-lime-brand bg-lime-brand/10')}
          onClick={() => setTool('arrow')}
        >
          <ArrowUpRight className="h-4 w-4" /> {t('tools.arrow')}
        </button>
        <button
          type="button"
          className={btn}
          disabled={!frame.arrows.length}
          onClick={() => update({ ...frame, arrows: frame.arrows.slice(0, -1) })}
        >
          <Undo2 className="h-4 w-4" /> {t('tools.undo_arrow')}
        </button>
        <button type="button" className={btn} onClick={exportPng}>
          <Download className="h-4 w-4" /> PNG
        </button>
      </div>
      <svg
        ref={svg}
        viewBox="0 0 160 100"
        xmlns="http://www.w3.org/2000/svg"
        role="application"
        aria-label={b.title}
        className="mt-3 block w-full touch-none select-none rounded-lg border border-line bg-[#0b0f14]"
        onPointerDown={(e) => {
          if (anim || tool !== 'arrow') return;
          const p = point(e);
          setDrag({ from: p, to: p });
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag) return;
          const p = point(e);
          if ('from' in drag) setDrag({ ...drag, to: p });
          else update({ ...frame, tokens: frame.tokens.map((q, i) => (i === drag.token ? p : q)) });
        }}
        onPointerUp={() => {
          if (drag && 'from' in drag) {
            const d = Math.hypot(drag.to.x - drag.from.x, drag.to.y - drag.from.y);
            if (d > 4 && frame.arrows.length < 24)
              update({ ...frame, arrows: [...frame.arrows, [drag.from, drag.to]] });
          }
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
      >
        <defs>
          <marker
            id={`ah-${b.id}`}
            viewBox="0 0 6 6"
            refX="5"
            refY="3"
            markerWidth="4"
            markerHeight="4"
            orient="auto-start-reverse"
          >
            <path d="M0 0 L6 3 L0 6 z" fill="#f5d547" />
          </marker>
        </defs>
        <Arena layout={b.layout} />
        {frame.arrows.map(([p, q], i) => arrow(p, q, i))}
        {live ? arrow(live.from, live.to, 'live') : null}
        {tokens.slice(0, TOKENS).map((p, i) => {
          const ally = i < 5;
          const objective = i === 10;
          return (
            <g
              key={i}
              data-token={i}
              style={{ cursor: tool === 'move' ? 'grab' : 'crosshair' }}
              onPointerDown={(e) => {
                if (anim || tool !== 'move') return;
                e.stopPropagation();
                setDrag({ token: i });
                svg.current?.setPointerCapture?.(e.pointerId);
              }}
            >
              <circle cx={p.x} cy={p.y} r="7" fill="transparent" />
              {objective ? (
                <path
                  d={`M${p.x} ${p.y - 4.6} L${p.x + 4.6} ${p.y} L${p.x} ${p.y + 4.6} L${p.x - 4.6} ${p.y} z`}
                  fill="#f5d547"
                  stroke="#0b0f14"
                  strokeWidth="0.6"
                />
              ) : (
                <>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="4.4"
                    fill={ally ? '#a4ee65' : '#f0625d'}
                    stroke="#0b0f14"
                    strokeWidth="0.6"
                  />
                  <text
                    x={p.x}
                    y={p.y + 1.7}
                    textAnchor="middle"
                    fontSize="4.8"
                    fontWeight="700"
                    fontFamily="sans-serif"
                    fill="#0b0f14"
                  >
                    {ally ? i + 1 : String.fromCharCode(60 + i)}
                  </text>
                </>
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {state.frames.map((_, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={cur === i}
            onClick={() => {
              cancelAnimationFrame(raf.current);
              setAnim(null);
              setAt(i);
            }}
            className={cx(btn, 'min-w-10 px-2', cur === i && 'border-lime-brand bg-lime-brand/10')}
            aria-label={t('tools.step_n', { n: i + 1 })}
          >
            {i + 1}
          </button>
        ))}
        <button
          type="button"
          className={btn}
          disabled={state.frames.length >= 6}
          onClick={() => {
            const f = state.frames[state.frames.length - 1] ?? startFrame();
            setState({ ...state, frames: [...state.frames, { tokens: f.tokens, arrows: [] }] });
            setAt(state.frames.length);
          }}
        >
          <Copy className="h-4 w-4" /> {t('tools.add_step')}
        </button>
        <button
          type="button"
          className={primary}
          disabled={state.frames.length < 2 || anim !== null}
          onClick={play}
        >
          <Play className="h-4 w-4" /> {t('tools.play_steps')}
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            setState({ frames: [startFrame()], note: state.note });
            setAt(0);
          }}
        >
          <RotateCcw className="h-4 w-4" /> {t('tools.reset')}
        </button>
      </div>
      <label className="mt-4 block text-sm font-medium text-white">
        {t('tools.board_note')}
        <textarea
          rows={3}
          value={state.note}
          onChange={(e) => setState({ ...state, note: e.target.value.slice(0, 1500) })}
          placeholder={t('tools.board_note_ph')}
          className="mt-2 w-full resize-y rounded-lg border border-line bg-ink/60 px-3 py-2.5 text-sm font-normal leading-relaxed text-white placeholder:text-muted-fg focus:border-lime-brand focus:outline-none"
        />
      </label>
      <p className="mt-1.5 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* ---------------------------------------------------------------------------------- match log */

interface Entry {
  at: string;
  won: boolean;
  cat: number;
  note: string;
}
const field =
  'mt-1 min-h-10 w-full rounded-lg border border-line bg-ink/60 px-3 text-sm text-white placeholder:text-muted-fg focus:border-lime-brand focus:outline-none';

export function MatchLogBlock({ b }: { b: Of<'matchlog'> }) {
  const { t, i18n } = useTranslation();
  const [log, setLog] = useLocal<Entry[]>(`gpa.tool.${b.id}`, []);
  const [won, setWon] = useState(false);
  const [cat, setCat] = useState(0);
  const [note, setNote] = useState('');
  const rank = useMemo(
    () =>
      b.categories
        .map((c, i) => ({ c, n: log.filter((e) => e.cat === i).length }))
        .filter((x) => x.n > 0)
        .sort((x, y) => y.n - x.n),
    [log, b.categories],
  );
  const top = rank[0];
  function csv() {
    const q = (s: string) => `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
    const rows = [
      [t('tools.date'), t('tools.result'), t('tools.main_error'), t('tools.what_happened')],
      ...log.map((e) => [
        new Date(e.at).toLocaleString(i18n.language),
        e.won ? t('tools.win') : t('tools.loss'),
        b.categories[e.cat] ?? '',
        e.note,
      ]),
    ];
    download(
      `gamepro-${b.id}.csv`,
      new Blob([`\ufeff${rows.map((r) => r.map(q).join(';')).join('\n')}`], { type: 'text/csv' }),
    );
  }
  return (
    <div className={box} data-tool="matchlog">
      <p className="hud-label text-lime-brand">
        <ClipboardList className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          setLog(
            [{ at: new Date().toISOString(), won, cat, note: note.trim() }, ...log].slice(0, 300),
          );
          setNote('');
        }}
      >
        <fieldset>
          <legend className="text-sm text-white/85">{t('tools.result')}</legend>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {[true, false].map((w) => (
              <button
                key={String(w)}
                type="button"
                aria-pressed={won === w}
                onClick={() => setWon(w)}
                className={cx(
                  btn,
                  won === w &&
                    (w ? 'border-lime-brand bg-lime-brand/15' : 'border-danger bg-danger/15'),
                )}
              >
                {w ? t('tools.win') : t('tools.loss')}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="text-sm text-white/85">
          {t('tools.main_error')}
          <select value={cat} onChange={(e) => setCat(Number(e.target.value))} className={field}>
            {b.categories.map((c, i) => (
              <option key={i} value={i} className="bg-ink">
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-white/85 sm:col-span-2">
          {t('tools.what_happened')}
          <input
            value={note}
            maxLength={240}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('tools.what_happened_ph')}
            className={field}
          />
        </label>
        <button type="submit" className={cx(primary, 'sm:col-span-2')}>
          <Plus className="h-4 w-4" /> {t('tools.log_match')}
        </button>
      </form>
      {log.length ? (
        <>
          <div className="mt-5 rounded-lg border border-line/60 bg-ink/40 p-4">
            <p className="text-sm font-semibold text-white">{t('tools.pareto')}</p>
            <ul className="mt-3 space-y-2">
              {rank.map((r, i) => (
                <li key={r.c} className="grid grid-cols-[minmax(0,1fr)_44px] items-center gap-x-3">
                  <span className="text-sm text-white/85">{r.c}</span>
                  <span className="text-right font-mono text-xs tabular-nums text-white/90">
                    {Math.round((r.n / log.length) * 100)}%
                  </span>
                  <span className="col-span-2 mt-1 h-2.5 overflow-hidden rounded bg-graphite">
                    <span
                      className="block h-full rounded transition-[width] duration-700"
                      style={{
                        width: `${(r.n / log.length) * 100}%`,
                        background: i === 0 ? 'var(--color-warning)' : 'var(--color-context)',
                      }}
                    />
                  </span>
                </li>
              ))}
            </ul>
            {top && log.length >= 5 ? (
              <p className="lb-pop mt-4 text-sm leading-relaxed text-white" aria-live="polite">
                {t('tools.top_error', { name: top.c, p: Math.round((top.n / log.length) * 100) })}
              </p>
            ) : (
              <p className="mt-4 text-xs text-muted-fg">
                {t('tools.need_more', { n: Math.max(0, 5 - log.length) })}
              </p>
            )}
          </div>
          <ul className="mt-3 max-h-72 divide-y divide-white/5 overflow-y-auto">
            {log.map((e, i) => (
              <li key={`${e.at}-${i}`} className="flex items-start gap-3 py-2 text-sm">
                <span
                  className={cx(
                    'mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full',
                    e.won ? 'bg-lime-brand' : 'bg-danger',
                  )}
                  role="img"
                  aria-label={e.won ? t('tools.win') : t('tools.loss')}
                />
                <span className="min-w-0 flex-1 break-words text-white/85">
                  <span className="font-medium text-white">{b.categories[e.cat]}</span>
                  {e.note ? ` · ${e.note}` : ''}
                  <span className="block text-[11px] text-muted-fg">
                    {new Date(e.at).toLocaleDateString(i18n.language)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setLog(log.filter((_, k) => k !== i))}
                  aria-label={t('tools.delete_entry')}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded text-muted-fg hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className={cx(btn, 'mt-3')} onClick={csv}>
            <Download className="h-4 w-4" /> {t('tools.export_csv')}
          </button>
        </>
      ) : null}
      <p className="mt-3 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* ----------------------------------------------------------------------------------- hotspots */

export function HotspotsBlock({ b, src }: { b: Of<'hotspots'>; src?: string }) {
  const { t } = useTranslation();
  const [on, setOn] = useState(0);
  const p = b.points[on];
  return (
    <figure className={box} data-tool="hotspots">
      <p className="hud-label mb-3 text-context">{t('tools.tap_points')}</p>
      <div className="relative overflow-hidden rounded-lg border border-line/70 bg-graphite">
        {src ? (
          <img src={src} alt={b.alt} loading="lazy" className="block h-auto w-full" />
        ) : (
          <div
            className="aspect-video animate-pulse bg-slate-panel"
            role="img"
            aria-label={b.alt}
          />
        )}
        {b.points.map((q, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={on === i}
            aria-label={`${i + 1}. ${q.title}`}
            onClick={() => setOn(i)}
            className={cx(
              'absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 font-mono text-sm font-bold shadow-lg transition sm:h-9 sm:w-9',
              on === i
                ? 'z-10 scale-110 border-white bg-lime-brand text-ink'
                : 'border-lime-brand bg-ink/85 text-lime-brand hover:scale-110',
            )}
            style={{ left: `${q.x}%`, top: `${q.y}%` }}
          >
            {i + 1}
          </button>
        ))}
      </div>
      {p ? (
        <div key={on} className="lb-pop mt-4" aria-live="polite">
          <p className="font-semibold text-white">
            <span className="mr-2 font-mono text-lime-brand">{on + 1}</span>
            {p.title}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-white/85">{p.md}</p>
        </div>
      ) : null}
      {b.caption ? (
        <figcaption className="mt-3 text-xs text-muted-fg">{b.caption}</figcaption>
      ) : null}
    </figure>
  );
}

/* -------------------------------------------------------------------------------------- order */

/** Same shuffle for everyone, and never the right answer from the start. */
export function shuffled(n: number): number[] {
  const step = n % 2 === 0 ? n - 1 : 2;
  return Array.from({ length: n }, (_, i) => (i * step + 1) % n);
}

export function OrderBlock({ b, storeKey }: { b: Of<'order'>; storeKey: string }) {
  const { t } = useTranslation();
  const n = b.items.length;
  const [saved, setSeq] = useLocal<number[]>(storeKey, []);
  const seq =
    saved.length === n && new Set(saved).size === n && saved.every((x) => x >= 0 && x < n)
      ? saved
      : shuffled(n);
  const [checked, setChecked] = useState(false);
  const right = seq.every((x, i) => x === i);
  const swap = (i: number, j: number) => {
    const next = [...seq];
    const a = next[i];
    const z = next[j];
    if (a === undefined || z === undefined) return;
    next[i] = z;
    next[j] = a;
    setSeq(next);
    setChecked(false);
  };
  return (
    <div className={box} data-tool="order">
      <p className="hud-label text-side-t">
        <ListOrdered className="mr-1 inline h-3.5 w-3.5" />
        {t('tools.put_in_order')}
      </p>
      <p className="mt-2 font-semibold text-white">{b.question}</p>
      <ol className="mt-4 space-y-2">
        {seq.map((x, i) => (
          <li
            key={x}
            className={cx(
              'flex items-center gap-2 rounded-lg border bg-ink/30 py-1.5 pl-3 pr-1.5 text-sm transition',
              checked
                ? x === i
                  ? 'border-lime-brand/60 bg-lime-brand/5'
                  : 'border-warning/60 bg-warning/5'
                : 'border-line',
            )}
          >
            <span className="font-mono text-xs text-muted-fg">{i + 1}</span>
            <span className="min-w-0 flex-1 text-white/90">{b.items[x]}</span>
            <button
              type="button"
              className="flex h-10 w-9 cursor-pointer items-center justify-center rounded text-white/80 hover:text-lime-brand disabled:opacity-25"
              disabled={i === 0}
              aria-label={`${t('tools.up')}: ${b.items[x]}`}
              onClick={() => swap(i, i - 1)}
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="flex h-10 w-9 cursor-pointer items-center justify-center rounded text-white/80 hover:text-lime-brand disabled:opacity-25"
              disabled={i === n - 1}
              aria-label={`${t('tools.down')}: ${b.items[x]}`}
              onClick={() => swap(i, i + 1)}
            >
              <ArrowDown className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className={cx(primary, 'mt-4')} onClick={() => setChecked(true)}>
        {t('tools.check')}
      </button>
      {checked ? (
        <div
          className={cx(
            'lb-pop mt-4 rounded-lg border p-4 text-sm leading-relaxed text-white/90',
            right ? 'border-lime-brand/40 bg-lime-brand/5' : 'border-warning/40 bg-warning/5',
          )}
          aria-live="polite"
        >
          <p className="mb-1 font-display text-sm font-bold uppercase tracking-tight text-white">
            {right ? t('tools.order_right') : t('tools.order_wrong')}
          </p>
          {right ? b.feedback : null}
        </div>
      ) : null}
    </div>
  );
}
