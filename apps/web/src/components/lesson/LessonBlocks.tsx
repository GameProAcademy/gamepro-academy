import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  ExternalLink,
  Gauge,
  Info,
  Lightbulb,
  Pause,
  Play,
  Quote as QuoteIcon,
  RotateCcw,
  Sparkles,
  Trophy,
  Wind,
} from 'lucide-react';
import { lessonContent, type LessonBlock, type LessonContent } from '@gamepro/shared';
import { api } from '../../lib/api';
import { cx } from '../ui';
import { useLocal } from './useLocal';
import {
  BoardBlock,
  ChartBlock,
  HotspotsBlock,
  MatchLogBlock,
  OrderBlock,
  PlannerBlock,
  TableBlock,
  TimerBlock,
} from './TrainingTools';
import {
  ContactsBlock,
  DialogueBlock,
  MessageBlock,
  PlayerCardBlock,
  RadarBlock,
  SorterBlock,
} from './CommunityTools';
import {
  BudgetBlock,
  ContractBlock,
  MediaKitBlock,
  PricingBlock,
  ScoreboardBlock,
} from './ResultsTools';

/* ------------------------------------------------------------------------------ light markdown */

/** Inline: **bold** and *italic*. Text only: never HTML. */
function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    out.push(
      tok.startsWith('**') ? (
        <strong key={`${keyBase}-${i++}`} className="font-semibold text-white">
          {tok.slice(2, -2)}
        </strong>
      ) : (
        <em key={`${keyBase}-${i++}`}>{tok.slice(1, -1)}</em>
      ),
    );
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Md({ md, className }: { md: string; className?: string }) {
  const parts = md.trim().split(/\n{2,}/);
  return (
    <div className={cx('space-y-3 leading-relaxed text-white/85', className)}>
      {parts.map((p, i) => {
        const lines = p.split('\n');
        if (lines.every((l) => /^\s*-\s+/.test(l))) {
          return (
            <ul key={i} className="space-y-1.5">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-lime-brand"
                  />
                  <span>{inline(l.replace(/^\s*-\s+/, ''), `${i}-${j}`)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) {
          return (
            <ol key={i} className="space-y-1.5">
              {lines.map((l, j) => (
                <li key={j} className="flex gap-2.5">
                  <span className="mt-0.5 font-mono text-xs text-lime-brand">{j + 1}.</span>
                  <span>{inline(l.replace(/^\s*\d+\.\s+/, ''), `${i}-${j}`)}</span>
                </li>
              ))}
            </ol>
          );
        }
        return <p key={i}>{inline(p.replace(/\n/g, ' '), String(i))}</p>;
      })}
    </div>
  );
}

/** Fades blocks in as they enter the viewport (respects reduced motion via CSS). */
function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="lb-reveal" data-shown={shown ? '' : undefined}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------------------------- media */

function fmt(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  return `${m}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

function AudioBlock({ src, title }: { src?: string; title: string }) {
  const { t } = useTranslation();
  const el = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);
  const rates = [1, 1.25, 1.5, 0.85];
  return (
    <div className="flex items-center gap-4 rounded-xl border border-line/70 bg-[var(--gradient-surface)] p-4 shadow-[var(--shadow-card)]">
      <button
        type="button"
        disabled={!src}
        onClick={() => {
          const a = el.current;
          if (!a) return;
          if (a.paused) void a.play();
          else a.pause();
        }}
        aria-label={playing ? t('blocks.pause') : t('blocks.play')}
        className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-lime-brand text-ink shadow-[var(--shadow-glow)] transition hover:scale-105 disabled:opacity-50"
      >
        {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="hud-label text-lime-brand">{t('blocks.listen')}</p>
        <p className="truncate font-display text-sm font-bold uppercase tracking-tight">{title}</p>
        <div className="mt-2 flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={dur || 1}
            step={0.1}
            value={time}
            onChange={(e) => {
              if (el.current) el.current.currentTime = Number(e.target.value);
            }}
            aria-label={t('blocks.seek')}
            className="h-1 flex-1 cursor-pointer accent-[var(--color-lime-brand)]"
          />
          <span className="font-mono text-[11px] tabular-nums text-muted-fg">
            {fmt(time)} / {fmt(dur)}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = rates[(rates.indexOf(rate) + 1) % rates.length] ?? 1;
              setRate(next);
              if (el.current) el.current.playbackRate = next;
            }}
            className="cursor-pointer rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-white/80 hover:border-lime-brand"
            aria-label={t('blocks.speed')}
          >
            {rate}x
          </button>
        </div>
      </div>
      {src ? (
        <audio
          ref={el}
          src={src}
          preload="metadata"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
        />
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------------------------- breathing */

const PATTERNS = {
  'cyclic-sigh': [
    { key: 'inhale', secs: 2, scale: 0.8 },
    { key: 'inhale_more', secs: 1, scale: 1 },
    { key: 'exhale', secs: 6, scale: 0.35 },
  ],
  box: [
    { key: 'inhale', secs: 4, scale: 1 },
    { key: 'hold', secs: 4, scale: 1 },
    { key: 'exhale', secs: 4, scale: 0.35 },
    { key: 'hold', secs: 4, scale: 0.35 },
  ],
} as const;

function BreathingBlock({
  pattern,
  rounds,
  title,
}: {
  pattern: keyof typeof PATTERNS;
  rounds: number;
  title?: string;
}) {
  const { t } = useTranslation();
  const steps = PATTERNS[pattern];
  const [run, setRun] = useState(false);
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(1);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!run) return;
    const cur = steps[step];
    if (!cur) return;
    const id = window.setTimeout(() => {
      if (step + 1 < steps.length) setStep(step + 1);
      else if (round < rounds) {
        setStep(0);
        setRound(round + 1);
      } else {
        setRun(false);
        setDone(true);
      }
    }, cur.secs * 1000);
    return () => window.clearTimeout(id);
  }, [run, step, round, rounds, steps]);
  const cur = steps[step] ?? steps[0];
  return (
    <div className="overflow-hidden rounded-xl border border-context/30 bg-[radial-gradient(circle_at_50%_40%,oklch(0.3_0.05_200/.45),transparent_65%)] p-6 text-center">
      <p className="hud-label text-context">
        <Wind className="mr-1 inline h-3.5 w-3.5" />
        {title ?? t(`blocks.breath_${pattern}`)}
      </p>
      <div className="relative mx-auto my-6 flex h-48 w-48 items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-context/20" />
        <div
          className="absolute rounded-full bg-[radial-gradient(circle,oklch(0.85_0.12_190/.9),oklch(0.55_0.12_200/.35))] shadow-[0_0_60px_oklch(0.8_0.12_195/.45)]"
          style={{
            inset: 0,
            transform: `scale(${run ? cur.scale : 0.45})`,
            transition: `transform ${run ? cur.secs : 0.6}s ease-in-out`,
          }}
        />
        <span className="relative font-display text-lg font-bold uppercase tracking-tight text-ink">
          {run ? t(`blocks.${cur.key}`) : done ? t('blocks.breath_done') : t('blocks.ready')}
        </span>
      </div>
      <p className="font-mono text-xs text-muted-fg" aria-live="polite">
        {run ? t('blocks.round', { n: round, total: rounds }) : '\u00a0'}
      </p>
      <button
        type="button"
        onClick={() => {
          if (run) {
            setRun(false);
            return;
          }
          setDone(false);
          setStep(0);
          setRound(1);
          setRun(true);
        }}
        className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-context/50 px-4 py-2 text-sm font-semibold text-white hover:bg-context/10"
      >
        {run ? (
          <Pause className="h-4 w-4" />
        ) : done ? (
          <RotateCcw className="h-4 w-4" />
        ) : (
          <Play className="h-4 w-4" />
        )}
        {run ? t('blocks.stop') : done ? t('blocks.again') : t('blocks.start')}
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------------------- interactive */

function FlipCard({ front, back }: { front: string; back: string }) {
  const { t } = useTranslation();
  const [flip, setFlip] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setFlip(!flip)}
      aria-pressed={flip}
      className="group h-44 w-full cursor-pointer [perspective:1000px]"
      aria-label={flip ? back : `${front} · ${t('blocks.flip')}`}
    >
      <span
        className="relative block h-full w-full transition-transform duration-500 [transform-style:preserve-3d]"
        style={{ transform: flip ? 'rotateY(180deg)' : undefined }}
      >
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-[var(--gradient-surface)] p-4 text-center [backface-visibility:hidden]">
          <span className="font-display text-base font-bold uppercase leading-tight tracking-tight">
            {front}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-lime-brand">
            {t('blocks.flip')}
          </span>
        </span>
        <span className="absolute inset-0 flex items-center justify-center rounded-xl border border-lime-brand/40 bg-lime-brand/10 p-4 text-center text-sm leading-relaxed text-white [backface-visibility:hidden] [transform:rotateY(180deg)]">
          {back}
        </span>
      </span>
    </button>
  );
}

function CountUp({ value }: { value: string }) {
  const m = /^([^\d]*)(\d+(?:[.,]\d+)?)(.*)$/.exec(value);
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(m ? `${m[1]}0${m[3]}` : value);
  useEffect(() => {
    if (!m) return;
    const el = ref.current;
    const target = Number((m[2] ?? '0').replace(',', '.'));
    const decimals = (m[2] ?? '').split(/[.,]/)[1]?.length ?? 0;
    const sep = (m[2] ?? '').includes(',') ? ',' : '.';
    let raf = 0;
    const startAnim = () => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 1200);
        const v = target * (1 - Math.pow(1 - k, 3));
        setShown(`${m[1]}${v.toFixed(decimals).replace('.', sep)}${m[3]}`);
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(value);
      return;
    }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        io.disconnect();
        startAnim();
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <span ref={ref}>{shown}</span>;
}

function ScaleBlock({
  storeKey,
  b,
}: {
  storeKey: string;
  b: Extract<LessonBlock, { type: 'scale' }>;
}) {
  const { t } = useTranslation();
  const [v, setV] = useLocal<number | null>(storeKey, null);
  const band = v === null ? undefined : b.bands.find((x) => v >= x.from && v <= x.to);
  return (
    <div className="rounded-xl border border-line/70 bg-graphite/60 p-5">
      <p className="hud-label text-lime-brand">
        <Gauge className="mr-1 inline h-3.5 w-3.5" />
        {t('blocks.self_check')}
      </p>
      <p className="mt-2 font-semibold text-white">{b.question}</p>
      <div className="mt-4 grid grid-cols-11 gap-1">
        {Array.from({ length: 11 }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setV(i)}
            aria-pressed={v === i}
            className={cx(
              'cursor-pointer rounded-md border py-2 font-mono text-sm transition',
              v === i
                ? 'border-lime-brand bg-lime-brand text-ink'
                : 'border-line bg-ink/40 text-white/80 hover:border-lime-brand/60',
            )}
          >
            {i}
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted-fg">
        <span>{b.minLabel}</span>
        <span>{b.maxLabel}</span>
      </div>
      {band ? (
        <div className="lb-pop mt-4 rounded-lg border border-lime-brand/30 bg-lime-brand/5 p-4">
          <Md md={band.md} />
        </div>
      ) : null}
    </div>
  );
}

function ChoiceBlock({
  storeKey,
  b,
}: {
  storeKey: string;
  b: Extract<LessonBlock, { type: 'choice' }>;
}) {
  const { t } = useTranslation();
  const [pick, setPick] = useLocal<number | null>(storeKey, null);
  const chosen = pick === null ? undefined : b.options[pick];
  return (
    <div className="rounded-xl border border-line/70 bg-graphite/60 p-5">
      <p className="hud-label text-side-t">
        <Sparkles className="mr-1 inline h-3.5 w-3.5" />
        {t('blocks.what_would_you_do')}
      </p>
      <p className="mt-2 font-semibold text-white">{b.question}</p>
      <div className="mt-4 grid gap-2">
        {b.options.map((o, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setPick(i)}
            aria-pressed={pick === i}
            className={cx(
              'cursor-pointer rounded-lg border px-4 py-3 text-left text-sm transition',
              pick === i
                ? o.best
                  ? 'border-lime-brand bg-lime-brand/10 text-white'
                  : 'border-warning/70 bg-warning/10 text-white'
                : pick !== null && o.best
                  ? 'border-lime-brand/50 text-white/90'
                  : 'border-line bg-ink/30 text-white/85 hover:border-line-strong',
            )}
          >
            <span className="mr-2 font-mono text-xs text-muted-fg">
              {String.fromCharCode(65 + i)}
            </span>
            {o.label}
          </button>
        ))}
      </div>
      {chosen ? (
        <div
          className={cx(
            'lb-pop mt-4 rounded-lg border p-4',
            chosen.best ? 'border-lime-brand/40 bg-lime-brand/5' : 'border-warning/40 bg-warning/5',
          )}
          aria-live="polite"
        >
          <p className="mb-1 font-display text-sm font-bold uppercase tracking-tight">
            {chosen.best ? t('blocks.best_choice') : t('blocks.think_again')}
          </p>
          <Md md={chosen.feedback} />
        </div>
      ) : null}
    </div>
  );
}

function Checklist({
  storeKey,
  b,
}: {
  storeKey: string;
  b: Extract<LessonBlock, { type: 'checklist' }>;
}) {
  const { t } = useTranslation();
  const [done, setDone] = useLocal<number[]>(storeKey, []);
  const all = done.length === b.items.length;
  return (
    <div className="rounded-xl border border-line/70 bg-graphite/60 p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="hud-label text-lime-brand">
          <BookOpenCheck className="mr-1 inline h-3.5 w-3.5" />
          {b.title ?? t('blocks.checklist')}
        </p>
        <span className="font-mono text-xs tabular-nums text-muted-fg">
          {done.length}/{b.items.length}
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {b.items.map((it, i) => {
          const on = done.includes(i);
          return (
            <li key={i}>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-white/[0.03]">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setDone(on ? done.filter((x) => x !== i) : [...done, i])}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cx(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition peer-focus-visible:ring-2 peer-focus-visible:ring-lime-brand',
                    on ? 'border-lime-brand bg-lime-brand text-ink' : 'border-line-strong',
                  )}
                >
                  {on ? <Check className="h-3.5 w-3.5" /> : null}
                </span>
                <span
                  className={cx(
                    'text-sm leading-relaxed',
                    on ? 'text-white/55 line-through' : 'text-white/90',
                  )}
                >
                  {it}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {all ? (
        <p className="lb-pop mt-3 flex items-center gap-2 text-sm font-semibold text-lime-brand">
          <Trophy className="h-4 w-4" /> {t('blocks.checklist_done')}
        </p>
      ) : null}
    </div>
  );
}

function Reflection({
  storeKey,
  b,
}: {
  storeKey: string;
  b: Extract<LessonBlock, { type: 'reflection' }>;
}) {
  const { t } = useTranslation();
  const [text, setText] = useLocal<string>(storeKey, '');
  return (
    <div className="rounded-xl border border-side-t/30 bg-side-t/[0.04] p-5">
      <p className="hud-label text-side-t">{t('blocks.your_turn')}</p>
      <label className="mt-2 block font-semibold text-white" htmlFor={storeKey}>
        {b.prompt}
      </label>
      <textarea
        id={storeKey}
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 4000))}
        placeholder={b.placeholder}
        rows={4}
        className="mt-3 w-full resize-y rounded-lg border border-line bg-ink/60 px-3 py-2.5 text-sm leading-relaxed text-white placeholder:text-muted-fg focus:border-side-t focus:outline-none"
      />
      <p className="mt-1.5 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* ------------------------------------------------------------------------------------ blocks */

const CALLOUT = {
  info: { Icon: Info, cls: 'border-context/40 bg-context/[0.06]', label: 'text-context' },
  tip: {
    Icon: Lightbulb,
    cls: 'border-lime-brand/40 bg-lime-brand/[0.06]',
    label: 'text-lime-brand',
  },
  warning: {
    Icon: AlertTriangle,
    cls: 'border-warning/50 bg-warning/[0.07]',
    label: 'text-warning',
  },
  pro: { Icon: Trophy, cls: 'border-side-t/40 bg-side-t/[0.06]', label: 'text-side-t' },
  story: { Icon: BookOpenCheck, cls: 'border-side-ct/40 bg-side-ct/[0.06]', label: 'text-side-ct' },
} as const;

function Block({
  b,
  urls,
  storeBase,
}: {
  b: LessonBlock;
  urls: Record<string, string>;
  storeBase: string;
}) {
  const { t } = useTranslation();
  switch (b.type) {
    case 'heading':
      return b.level === 3 ? (
        <h3 className="font-display text-lg font-bold uppercase tracking-tight text-white">
          {b.text}
        </h3>
      ) : (
        <h2 className="flex items-center gap-3 font-display text-xl font-bold uppercase tracking-tight text-white sm:text-2xl">
          <span aria-hidden="true" className="h-5 w-1 rounded bg-[var(--gradient-primary)]" />
          {b.text}
        </h2>
      );
    case 'text':
      return <Md md={b.md} />;
    case 'image': {
      const src = urls[b.src];
      return (
        <figure className={cx(b.wide ? '-mx-1 sm:-mx-4' : '')}>
          <div className="overflow-hidden rounded-xl border border-line/70 bg-graphite">
            {src ? (
              <img
                src={src}
                alt={b.alt}
                loading="lazy"
                className="lb-kenburns block h-auto w-full"
              />
            ) : (
              <div
                className="aspect-video animate-pulse bg-slate-panel"
                role="img"
                aria-label={b.alt}
              />
            )}
          </div>
          {b.caption || b.credit ? (
            <figcaption className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-muted-fg">
              <span>{b.caption}</span>
              {b.credit ? <span className="opacity-70">{b.credit}</span> : null}
            </figcaption>
          ) : null}
        </figure>
      );
    }
    case 'audio':
      return <AudioBlock src={urls[b.src]} title={b.title} />;
    case 'video': {
      const src = urls[b.src];
      const poster = b.poster ? urls[b.poster] : undefined;
      return (
        <figure className="overflow-hidden rounded-xl border border-line/70 bg-black shadow-[var(--shadow-elevated)]">
          {src ? (
            <video
              controls
              playsInline
              preload="metadata"
              poster={poster}
              src={src}
              className="block aspect-video w-full bg-black"
              aria-label={b.title}
            >
              {b.captions && urls[b.captions] ? (
                <track kind="captions" src={urls[b.captions]} default />
              ) : null}
            </video>
          ) : (
            <div className="aspect-video animate-pulse bg-slate-panel" />
          )}
        </figure>
      );
    }
    case 'callout': {
      const c = CALLOUT[b.tone];
      return (
        <aside className={cx('rounded-xl border p-5', c.cls)}>
          <p
            className={cx(
              'mb-2 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-tight',
              c.label,
            )}
          >
            <c.Icon className="h-4 w-4" aria-hidden="true" />
            {b.title ?? t(`blocks.callout_${b.tone}`)}
          </p>
          <Md md={b.md} />
        </aside>
      );
    }
    case 'quote':
      return (
        <blockquote className="relative rounded-xl border-l-4 border-lime-brand bg-graphite/50 py-5 pl-6 pr-5">
          <QuoteIcon
            aria-hidden="true"
            className="absolute right-4 top-4 h-8 w-8 text-lime-brand/15"
          />
          <p className="font-display text-lg font-semibold leading-snug text-white sm:text-xl">
            “{b.text}”
          </p>
          {b.author ? <footer className="mt-2 text-sm text-muted-fg">— {b.author}</footer> : null}
        </blockquote>
      );
    case 'stats':
      return (
        <div className={cx('grid gap-3', b.items.length > 2 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
          {b.items.map((it, i) => (
            <div
              key={i}
              className="rounded-xl border border-line/70 bg-[var(--gradient-surface)] p-5"
            >
              <p className="text-gradient-primary font-display text-3xl font-bold tracking-tight sm:text-4xl">
                <CountUp value={it.value} />
              </p>
              <p className="mt-1 text-sm leading-snug text-white/85">{it.label}</p>
              {it.source ? <p className="mt-2 text-[11px] text-muted-fg">{it.source}</p> : null}
            </div>
          ))}
        </div>
      );
    case 'steps':
      return (
        <ol className="relative space-y-4 border-l border-line pl-6">
          {b.items.map((s, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[37px] flex h-7 w-7 items-center justify-center rounded-full border border-lime-brand/50 bg-ink font-mono text-xs text-lime-brand">
                {i + 1}
              </span>
              <p className="font-semibold text-white">{s.title}</p>
              {s.md ? <Md md={s.md} className="mt-1 text-sm" /> : null}
            </li>
          ))}
        </ol>
      );
    case 'flipcards':
      return (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {b.items.map((c, i) => (
            <FlipCard key={i} front={c.front} back={c.back} />
          ))}
        </div>
      );
    case 'checklist':
      return <Checklist storeKey={`${storeBase}.${b.id}`} b={b} />;
    case 'reflection':
      return <Reflection storeKey={`${storeBase}.${b.id}`} b={b} />;
    case 'breathing':
      return <BreathingBlock pattern={b.pattern} rounds={b.rounds} title={b.title} />;
    case 'scale':
      return <ScaleBlock storeKey={`${storeBase}.${b.id}`} b={b} />;
    case 'choice':
      return <ChoiceBlock storeKey={`${storeBase}.${b.id}`} b={b} />;
    case 'compare':
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { side: b.left, cls: 'border-danger/40 bg-danger/[0.05]', dot: 'bg-danger' },
            {
              side: b.right,
              cls: 'border-lime-brand/40 bg-lime-brand/[0.05]',
              dot: 'bg-lime-brand',
            },
          ].map(({ side, cls, dot }, i) => (
            <div key={i} className={cx('rounded-xl border p-5', cls)}>
              <p className="font-display text-sm font-bold uppercase tracking-tight text-white">
                {side.title}
              </p>
              <ul className="mt-3 space-y-2">
                {side.items.map((x, j) => (
                  <li key={j} className="flex gap-2.5 text-sm leading-relaxed text-white/85">
                    <span
                      aria-hidden="true"
                      className={cx('mt-2 h-1.5 w-1.5 shrink-0 rounded-full', dot)}
                    />
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      );
    case 'timeline':
      return (
        <div className="grid gap-3">
          {b.items.map((it, i) => (
            <div
              key={i}
              className="grid grid-cols-[84px_1fr] gap-4 rounded-xl border border-line/60 bg-graphite/40 p-4"
            >
              <span className="font-mono text-xs uppercase tracking-[0.12em] text-lime-brand">
                {it.label}
              </span>
              <div>
                <p className="font-semibold text-white">{it.title}</p>
                {it.md ? <Md md={it.md} className="mt-1 text-sm" /> : null}
              </div>
            </div>
          ))}
        </div>
      );
    case 'sources':
      return (
        <details className="rounded-xl border border-line/60 bg-graphite/30 p-4">
          <summary className="cursor-pointer font-mono text-xs uppercase tracking-[0.12em] text-muted-fg">
            {t('blocks.sources')} ({b.items.length})
          </summary>
          <ul className="mt-3 space-y-1.5">
            {b.items.map((s, i) => (
              <li key={i}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex items-start gap-1.5 text-sm text-context hover:underline"
                >
                  <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {s.title}
                </a>
              </li>
            ))}
          </ul>
        </details>
      );
    case 'table':
      return <TableBlock b={b} />;
    case 'chart':
      return <ChartBlock b={b} />;
    case 'timer':
      return <TimerBlock b={b} />;
    case 'planner':
      return <PlannerBlock b={b} />;
    case 'board':
      return <BoardBlock b={b} />;
    case 'matchlog':
      return <MatchLogBlock b={b} />;
    case 'hotspots':
      return <HotspotsBlock b={b} src={urls[b.src]} />;
    case 'order':
      return <OrderBlock b={b} storeKey={`${storeBase}.${b.id}`} />;
    case 'message':
      return <MessageBlock b={b} />;
    case 'dialogue':
      return <DialogueBlock b={b} />;
    case 'sorter':
      return <SorterBlock b={b} />;
    case 'radar':
      return <RadarBlock b={b} />;
    case 'contacts':
      return <ContactsBlock b={b} />;
    case 'playercard':
      return <PlayerCardBlock b={b} />;
    case 'mediakit':
      return <MediaKitBlock b={b} />;
    case 'pricing':
      return <PricingBlock b={b} />;
    case 'budget':
      return <BudgetBlock b={b} />;
    case 'contract':
      return <ContractBlock b={b} />;
    case 'scoreboard':
      return <ScoreboardBlock b={b} />;
    case 'divider':
      return <hr className="border-line/60" />;
  }
}

/** Renders a lesson's rich content; media comes as short-lived signed URLs from the API. */
export function LessonBlocks({
  content,
  lessonId,
  locale,
}: {
  content: unknown;
  lessonId: string;
  locale: string;
}) {
  const parsed = useMemo(() => lessonContent.safeParse(content), [content]);
  const doc: LessonContent | null = parsed.success ? parsed.data : null;
  const hasMedia = Boolean(
    doc?.blocks.some((b) => ['image', 'audio', 'video', 'hotspots'].includes(b.type)),
  );
  const media = useQuery({
    queryKey: ['lesson-media', lessonId, locale],
    queryFn: () =>
      api<{ urls: Record<string, string> }>(
        `/v1/lessons/${lessonId}/media?locale=${encodeURIComponent(locale)}`,
      ),
    enabled: hasMedia,
    staleTime: 4 * 3600_000, // URLs live 6 h
    refetchOnWindowFocus: false,
  });
  if (!doc) return null;
  const urls = media.data?.urls ?? {};
  const storeBase = `gpa.lb.${lessonId}`;
  return (
    <div className="space-y-7" data-lesson-blocks>
      {doc.blocks.map((b, i) => (
        <Reveal key={i}>
          <Block b={b} urls={urls} storeBase={storeBase} />
        </Reveal>
      ))}
    </div>
  );
}
