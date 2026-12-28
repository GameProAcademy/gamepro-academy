import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Check,
  Copy,
  Download,
  IdCard,
  ImagePlus,
  Layers,
  MessagesSquare,
  Plus,
  Radar as RadarIcon,
  RotateCcw,
  Save,
  Send,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';
import type { LessonBlock } from '@gamepro/shared';
import { cx } from '../ui';
import { box, btn, download, field, primary } from './toolKit';
import { useLocal } from './useLocal';

type Of<T extends LessonBlock['type']> = Extract<LessonBlock, { type: T }>;

/* ----------------------------------------------------------------------------------- message */

/** Template pieces: plain text, or a field with its value ('' while the student has not typed). */
export function fillTemplate(tpl: string, values: Record<string, string>) {
  const out: { key?: string; text: string }[] = [];
  let last = 0;
  for (const m of tpl.matchAll(/\{(\w+)\}/g)) {
    const before = tpl.slice(last, m.index);
    if (before) out.push({ text: before });
    last = m.index + m[0].length;
    let v = (values[m[1] ?? ''] ?? '').trim();
    // The sentence around the field already has its punctuation and capital letter.
    if (v && /^[.!?,;:]/.test(tpl.slice(last))) v = v.replace(/[.!?,;:]+$/, '');
    const head = tpl.slice(0, m.index);
    if (v && (head === '' || /[.!?]\s+$|\n$/.test(head)))
      v = v.charAt(0).toLocaleUpperCase() + v.slice(1);
    out.push({ key: m[1], text: v });
  }
  if (last < tpl.length) out.push({ text: tpl.slice(last) });
  return out;
}

export function MessageBlock({ b }: { b: Of<'message'> }) {
  const { t } = useTranslation();
  const [values, setValues] = useLocal<Record<string, string>>(`gpa.tool.${b.id}`, {});
  const [at, setAt] = useState(0);
  const [copied, setCopied] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const tpl = b.templates[at] ?? b.templates[0];
  if (!tpl) return null;
  const label = (key?: string) => b.fields.find((f) => f.key === key)?.label ?? key ?? '';
  const flat = (s: string) =>
    fillTemplate(s, values)
      .map((p) => (p.key && !p.text ? `[${label(p.key)}]` : p.text))
      .join('');
  const view = (s: string) =>
    fillTemplate(s, values).map((p, i) =>
      p.key ? (
        <span
          key={i}
          className={cx(
            'rounded px-0.5',
            p.text ? 'bg-lime-brand/10 text-lime-brand' : 'bg-warning/15 text-warning',
          )}
        >
          {p.text || `[${label(p.key)}]`}
        </span>
      ) : (
        <span key={i}>{p.text}</span>
      ),
    );
  const body = flat(tpl.body);
  const used = b.fields.filter((f) => `${tpl.subject ?? ''}${tpl.body}`.includes(`{${f.key}}`));
  const missing = used.filter((f) => !values[f.key]?.trim()).length;
  async function copy() {
    try {
      await navigator.clipboard.writeText(body);
    } catch {
      area.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  }
  return (
    <div className={box} data-tool="message">
      <p className="hud-label text-lime-brand">
        <Send className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      {b.templates.length > 1 ? (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t('tools.models')}>
          {b.templates.map((x, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={at === i}
              onClick={() => setAt(i)}
              className={cx(btn, at === i && 'border-lime-brand bg-lime-brand/10')}
            >
              {x.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          {used.map((f) => (
            <label key={f.key} className="text-sm text-white/85">
              {f.label}
              {f.long ? (
                <textarea
                  rows={2}
                  value={values[f.key] ?? ''}
                  maxLength={400}
                  placeholder={f.placeholder}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                  className={cx(field, 'resize-y py-2 leading-relaxed')}
                />
              ) : (
                <input
                  value={values[f.key] ?? ''}
                  maxLength={200}
                  placeholder={f.placeholder}
                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                  className={field}
                />
              )}
            </label>
          ))}
        </div>
        <div className="flex flex-col rounded-lg border border-line/60 bg-ink/50 p-4">
          {tpl.subject ? (
            <p className="mb-3 break-words border-b border-line/60 pb-3 text-sm text-white">
              <span className="mr-2 text-xs text-muted-fg">{t('tools.subject')}</span>
              {view(tpl.subject)}
            </p>
          ) : null}
          <p className="flex-1 whitespace-pre-line break-words text-sm leading-relaxed text-white/90">
            {view(tpl.body)}
          </p>
          <textarea
            ref={area}
            readOnly
            value={body}
            tabIndex={-1}
            aria-hidden
            className="sr-only"
          />
          <p className="mt-4 text-xs text-muted-fg" aria-live="polite">
            {missing
              ? t('tools.fields_missing', { n: missing })
              : t('tools.words', { n: body.split(/\s+/).filter(Boolean).length })}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={() => void copy()}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? t('tools.copied') : t('tools.copy')}
            </button>
            {typeof navigator !== 'undefined' && 'share' in navigator ? (
              <button
                type="button"
                className={btn}
                onClick={() =>
                  void navigator
                    .share({ text: body, ...(tpl.subject ? { title: flat(tpl.subject) } : {}) })
                    .catch(() => undefined)
                }
              >
                <Share2 className="h-4 w-4" /> {t('tools.share')}
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* ---------------------------------------------------------------------------------- dialogue */

export function DialogueBlock({ b }: { b: Of<'dialogue'> }) {
  const { t } = useTranslation();
  const [picks, setPicks] = useState<number[]>([]);
  const [open, setOpen] = useState(0); // steps already on screen (0 = first one)
  const option = (i: number) => {
    const p = picks[i];
    return p === undefined ? undefined : b.steps[i]?.options[p];
  };
  const score = b.steps.reduce((n, _, i) => n + (option(i)?.effect ?? 0), 0);
  const best = b.steps.reduce((n, s) => n + Math.max(...s.options.map((o) => o.effect)), 0);
  const worst = b.steps.reduce((n, s) => n + Math.min(...s.options.map((o) => o.effect)), 0);
  const level = Math.round(((score - worst) / Math.max(1, best - worst)) * 100);
  const over = picks.length === b.steps.length;
  const ending = over
    ? [...b.endings].sort((x, y) => x.min - y.min).reduce((e, x) => (score >= x.min ? x : e))
    : undefined;
  const color = level >= 60 ? 'bg-lime-brand' : level >= 35 ? 'bg-side-t' : 'bg-danger';
  return (
    <div className={box} data-tool="dialogue">
      <p className="hud-label text-side-t">
        <MessagesSquare className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.intro ? <p className="mt-2 text-sm leading-relaxed text-white/80">{b.intro}</p> : null}
      <div className="mt-4">
        <div className="flex justify-between text-xs text-white/80">
          <span>{b.meter}</span>
          <span className="font-mono tabular-nums">{level}%</span>
        </div>
        <div
          className="mt-1.5 h-2.5 overflow-hidden rounded bg-ink"
          role="progressbar"
          aria-label={b.meter}
          aria-valuenow={level}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={cx('h-full rounded transition-[width] duration-700', color)}
            style={{ width: `${level}%` }}
          />
        </div>
      </div>
      <ol className="mt-5 space-y-6">
        {b.steps.slice(0, open + 1).map((s, i) => {
          const o = option(i);
          return (
            <li key={i} className="space-y-3">
              <Bubble who={s.who} text={s.text} />
              {o ? (
                <>
                  <Bubble who={t('tools.you')} text={o.label} me />
                  <Bubble who={s.who} text={o.reply} />
                  <p
                    className={cx(
                      'lb-pop rounded-lg border p-3 text-sm leading-relaxed text-white/90',
                      o.effect > 0
                        ? 'border-lime-brand/40 bg-lime-brand/5'
                        : o.effect < 0
                          ? 'border-danger/40 bg-danger/5'
                          : 'border-line bg-ink/40',
                    )}
                    aria-live="polite"
                  >
                    <span className="mr-2 font-mono text-xs font-bold">
                      {o.effect > 0 ? `+${o.effect}` : o.effect}
                    </span>
                    {o.feedback}
                  </p>
                  {i === open && i < b.steps.length - 1 ? (
                    <button type="button" className={primary} onClick={() => setOpen(i + 1)}>
                      {t('tools.continue')}
                    </button>
                  ) : null}
                </>
              ) : (
                <div className="grid gap-2" role="group" aria-label={t('tools.your_answer')}>
                  <p className="text-xs text-muted-fg">{t('tools.your_answer')}</p>
                  {s.options.map((x, j) => (
                    <button
                      key={j}
                      type="button"
                      onClick={() => setPicks([...picks, j])}
                      className="cursor-pointer rounded-lg border border-line bg-ink/30 px-4 py-3 text-left text-sm text-white/90 transition hover:border-lime-brand/60"
                    >
                      {x.label}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {ending ? (
        <div className="lb-pop mt-6 rounded-lg border border-side-t/40 bg-side-t/[0.06] p-4">
          <p className="hud-label text-side-t">{t('tools.ending')}</p>
          <p className="mt-1.5 font-display text-lg font-bold text-white">{ending.title}</p>
          <p className="mt-1 text-sm leading-relaxed text-white/90">
            {ending.md.replace(/\*\*/g, '')}
          </p>
          <button
            type="button"
            className={cx(btn, 'mt-4')}
            onClick={() => {
              setPicks([]);
              setOpen(0);
            }}
          >
            <RotateCcw className="h-4 w-4" /> {t('tools.try_again')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Bubble({ who, text, me }: { who: string; text: string; me?: boolean }) {
  return (
    <div className={cx('lb-pop flex', me && 'justify-end')}>
      <div
        className={cx(
          'max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[75%]',
          me
            ? 'rounded-br-sm bg-lime-brand/15 text-white'
            : 'rounded-bl-sm bg-slate-panel text-white/90',
        )}
      >
        <span className={cx('block text-[11px]', me ? 'text-lime-brand' : 'text-context')}>
          {who}
        </span>
        {text}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------ sorter */

export function SorterBlock({ b }: { b: Of<'sorter'> }) {
  const { t } = useTranslation();
  const [ans, setAns] = useState<number[]>([]);
  const [show, setShow] = useState(0);
  const n = b.cards.length;
  const card = b.cards[show];
  const given = ans[show];
  const right = ans.filter((a, i) => a === b.cards[i]?.bucket).length;
  return (
    <div className={box} data-tool="sorter">
      <div className="flex items-start justify-between gap-3">
        <p className="hud-label text-context">
          <Layers className="mr-1 inline h-3.5 w-3.5" />
          {t('tools.sort_cards')}
        </p>
        <span className="font-mono text-xs tabular-nums text-muted-fg">
          {Math.min(show + 1, n)}/{n}
        </span>
      </div>
      <p className="mt-2 font-semibold text-white">{b.question}</p>
      {card ? (
        <div key={show} className="lb-pop mt-4">
          <p className="flex min-h-28 items-center justify-center rounded-xl border border-line-strong bg-gradient-to-b from-slate-panel to-graphite px-5 py-6 text-center text-base leading-relaxed text-white">
            {card.text}
          </p>
          <div
            className={cx(
              'mt-3 grid gap-2',
              b.buckets.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
            )}
          >
            {b.buckets.map((k, i) => (
              <button
                key={i}
                type="button"
                disabled={given !== undefined}
                aria-pressed={given === i}
                onClick={() => setAns([...ans, i])}
                className={cx(
                  btn,
                  'min-h-12 px-2 font-semibold disabled:opacity-100',
                  given !== undefined &&
                    (i === card.bucket
                      ? 'border-lime-brand bg-lime-brand/15 text-white'
                      : given === i
                        ? 'border-danger bg-danger/15'
                        : 'opacity-40!'),
                )}
              >
                {k}
              </button>
            ))}
          </div>
          {given !== undefined ? (
            <div className="lb-pop mt-3" aria-live="polite">
              <p className="text-sm leading-relaxed text-white/90">
                <strong className={given === card.bucket ? 'text-lime-brand' : 'text-warning'}>
                  {given === card.bucket ? t('tools.sort_right') : t('tools.sort_wrong')}
                </strong>{' '}
                {card.why}
              </p>
              <button
                type="button"
                className={cx(primary, 'mt-3')}
                onClick={() => setShow(show + 1)}
              >
                {show + 1 < n ? t('tools.next_card') : t('tools.see_score')}
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="lb-pop mt-4 text-center" aria-live="polite">
          <p className="font-display text-4xl font-bold text-lime-brand">
            {right}/{n}
          </p>
          <p className="mt-2 text-sm text-white/85">
            {right === n
              ? t('tools.score_full')
              : right >= n * 0.6
                ? t('tools.score_good')
                : t('tools.score_low')}
          </p>
          <button
            type="button"
            className={cx(btn, 'mt-4')}
            onClick={() => {
              setAns([]);
              setShow(0);
            }}
          >
            <RotateCcw className="h-4 w-4" /> {t('tools.try_again')}
          </button>
        </div>
      )}
      <div className="mt-4 flex justify-center gap-1.5" aria-hidden="true">
        {b.cards.map((c, i) => (
          <span
            key={i}
            className={cx(
              'h-1.5 w-6 max-w-[8%] rounded-full',
              ans[i] === undefined
                ? 'bg-line'
                : ans[i] === c.bucket
                  ? 'bg-lime-brand'
                  : 'bg-warning',
            )}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------- radar */

interface RadarState {
  now: number[];
  saved: { at: string; v: number[] }[];
}

export function RadarBlock({ b }: { b: Of<'radar'> }) {
  const { t, i18n } = useTranslation();
  const n = b.axes.length;
  const [st, setSt] = useLocal<RadarState>(`gpa.tool.${b.id}`, { now: [], saved: [] });
  const now = b.axes.map((_, i) => Math.min(10, Math.max(0, st.now[i] ?? 5)));
  const saved = st.saved.filter((s) => s.v.length === n);
  const first = saved[0];
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [150 + Math.cos(a) * v * 9.4, 125 + Math.sin(a) * v * 9.4] as const;
  };
  const shape = (v: number[]) => v.map((x, i) => pt(i, x).join(',')).join(' ');
  const low = now.indexOf(Math.min(...now));
  const touched = st.now.length > 0;
  const date = (s: string) => new Date(s).toLocaleDateString(i18n.language);
  return (
    <div className={box} data-tool="radar">
      <p className="hud-label text-lime-brand">
        <RadarIcon className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <div className="mt-4 grid items-center gap-5 md:grid-cols-2">
        <svg
          viewBox="-45 0 390 250"
          role="img"
          aria-label={b.axes.map((a, i) => `${a.label}: ${now[i]}`).join(', ')}
          className="mx-auto w-full max-w-md"
        >
          {[2, 4, 6, 8, 10].map((r) => (
            <polygon
              key={r}
              points={shape(now.map(() => r))}
              fill={r === 10 ? 'rgb(255 255 255 / 0.03)' : 'none'}
              stroke="var(--color-line)"
              strokeWidth="1"
            />
          ))}
          {b.axes.map((_, i) => {
            const [x, y] = pt(i, 10);
            return <line key={i} x1="150" y1="125" x2={x} y2={y} stroke="var(--color-line)" />;
          })}
          {first ? (
            <polygon
              points={shape(first.v)}
              fill="none"
              stroke="var(--color-context)"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          ) : null}
          <polygon
            points={shape(now)}
            fill="color-mix(in oklab, var(--color-lime-brand) 24%, transparent)"
            stroke="var(--color-lime-brand)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {b.axes.map((a, i) => {
            const [x, y] = pt(i, now[i] ?? 0);
            const [lx, ly] = pt(i, 11.6);
            return (
              <g key={i}>
                <circle cx={x} cy={y} r="4" fill="var(--color-lime-brand)" />
                <text
                  x={lx}
                  y={ly + 4}
                  fontSize="11"
                  fontWeight="600"
                  fill="white"
                  textAnchor={Math.abs(lx - 150) < 8 ? 'middle' : lx > 150 ? 'start' : 'end'}
                >
                  {a.label}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="space-y-4">
          {b.axes.map((a, i) => (
            <label key={i} className="block text-sm">
              <span className="flex justify-between gap-3">
                <span className="font-semibold text-white">{a.label}</span>
                <span className="font-mono tabular-nums text-lime-brand">{now[i]}</span>
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-white/75">
                {a.question}
              </span>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={now[i]}
                aria-label={a.label}
                onChange={(e) =>
                  setSt({ ...st, now: now.map((v, k) => (k === i ? Number(e.target.value) : v)) })
                }
                className="mt-1 h-8 w-full cursor-pointer accent-[var(--color-lime-brand)]"
              />
            </label>
          ))}
        </div>
      </div>
      {touched ? (
        <p className="mt-4 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm leading-relaxed text-white/90">
          <strong className="text-warning">{b.axes[low]?.label}: </strong>
          {b.axes[low]?.tip}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={primary}
          onClick={() =>
            setSt({
              now,
              // The first measurement never leaves: it is the "before" of the comparison.
              saved: [...saved, { at: new Date().toISOString(), v: now }].filter(
                (_, i, all) => i === 0 || i >= all.length - 11,
              ),
            })
          }
        >
          <Save className="h-4 w-4" /> {t('tools.save_measure')}
        </button>
        {saved.length ? (
          <button type="button" className={btn} onClick={() => setSt({ now, saved: [] })}>
            <Trash2 className="h-4 w-4" /> {t('tools.clear_measures')}
          </button>
        ) : null}
      </div>
      {first ? (
        <div className="mt-4" aria-live="polite">
          <p className="text-xs text-white/75">
            <span className="mr-1.5 inline-block w-5 border-t-2 border-dashed border-context align-middle" />
            {t('tools.first_measure', { d: date(first.at) })}
          </p>
          <ul className="mt-2 flex flex-wrap gap-2 text-xs">
            {b.axes.map((a, i) => {
              const d = (now[i] ?? 0) - (first.v[i] ?? 0);
              return (
                <li
                  key={i}
                  className={cx(
                    'rounded-full border px-2.5 py-1',
                    d > 0
                      ? 'border-lime-brand/50 text-lime-brand'
                      : d < 0
                        ? 'border-warning/50 text-warning'
                        : 'border-line text-white/70',
                  )}
                >
                  {a.label} {d > 0 ? `+${d}` : d}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <p className="mt-3 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* ---------------------------------------------------------------------------------- contacts */

interface Person {
  name: string;
  note: string;
  stage: number;
  last: string;
}
const DAY = 86_400_000;

export function ContactsBlock({ b }: { b: Of<'contacts'> }) {
  const { t, i18n } = useTranslation();
  const [list, setList] = useLocal<Person[]>(`gpa.tool.${b.id}`, []);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [stage, setStage] = useState(0);
  const [today] = useState(() => Date.now());
  const rings = b.stages.length;
  const cold = (p: Person) => today - Date.parse(p.last) > 30 * DAY;
  const radius = (s: number) => 34 + ((s + 0.5) * 82) / rings;
  const spot = (p: Person, i: number) => {
    const same = list.filter((x) => x.stage === p.stage);
    const k = same.indexOf(p);
    const a = (Math.PI * 2 * k) / Math.max(same.length, 1) - Math.PI / 2 + p.stage * 0.55;
    return { x: 130 + Math.cos(a) * radius(p.stage), y: 130 + Math.sin(a) * radius(p.stage), i };
  };
  const change = (i: number, p: Partial<Person>) =>
    setList(list.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const waiting = list.filter(cold).length;
  return (
    <div className={box} data-tool="contacts">
      <p className="hud-label text-lime-brand">
        <Users className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <div className="mt-4 grid gap-5 md:grid-cols-[260px_minmax(0,1fr)]">
        <svg viewBox="0 0 260 260" className="mx-auto w-full max-w-[280px]" aria-hidden="true">
          {b.stages.map((s, i) => {
            const r = 34 + ((rings - i) * 82) / rings;
            return (
              <g key={s}>
                <circle
                  cx="130"
                  cy="130"
                  r={r}
                  fill="color-mix(in oklab, var(--color-lime-brand) 5%, transparent)"
                  stroke="var(--color-line-strong)"
                />
              </g>
            );
          })}
          <circle cx="130" cy="130" r="24" fill="var(--color-lime-brand)" />
          <text
            x="130"
            y="134"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="var(--color-ink)"
          >
            {t('tools.you')}
          </text>
          {list.map((p, i) => {
            const q = spot(p, i);
            const c = cold(p) ? 'var(--color-warning)' : 'var(--color-context)';
            return (
              <g key={`${p.name}-${i}`} className="lb-pop">
                <line x1="130" y1="130" x2={q.x} y2={q.y} stroke={c} opacity="0.25" />
                <circle
                  cx={q.x}
                  cy={q.y}
                  r="12"
                  fill="var(--color-graphite)"
                  stroke={c}
                  strokeWidth="2"
                />
                <text
                  x={q.x}
                  y={q.y + 3.5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="white"
                >
                  {p.name.slice(0, 2).toUpperCase()}
                </text>
              </g>
            );
          })}
        </svg>
        <form
          className="grid content-start gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || list.length >= 60) return;
            setList([
              ...list,
              { name: name.trim(), note: note.trim(), stage, last: new Date().toISOString() },
            ]);
            setName('');
            setNote('');
          }}
        >
          <label className="text-sm text-white/85">
            {t('tools.contact_name')}
            <input
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              className={field}
            />
          </label>
          <label className="text-sm text-white/85">
            {t('tools.contact_note')}
            <input
              value={note}
              maxLength={160}
              placeholder={t('tools.contact_note_ph')}
              onChange={(e) => setNote(e.target.value)}
              className={field}
            />
          </label>
          <label className="text-sm text-white/85">
            {t('tools.contact_circle')}
            <select
              value={stage}
              onChange={(e) => setStage(Number(e.target.value))}
              className={field}
            >
              {b.stages.map((s, i) => (
                <option key={i} value={i} className="bg-ink">
                  {s}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={primary} disabled={!name.trim()}>
            <Plus className="h-4 w-4" /> {t('tools.add_contact')}
          </button>
        </form>
      </div>
      {list.length ? (
        <>
          <p className="mt-5 text-sm text-white" aria-live="polite">
            {waiting ? t('tools.contacts_cold', { n: waiting }) : t('tools.contacts_ok')}
          </p>
          <ul className="mt-2 divide-y divide-white/5">
            {list.map((p, i) => (
              <li
                key={`${p.name}-${i}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3"
              >
                <span
                  className={cx(
                    'h-2.5 w-2.5 shrink-0 rounded-full',
                    cold(p) ? 'bg-warning' : 'bg-context',
                  )}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 basis-40 break-words text-sm text-white/85">
                  <span className="font-medium text-white">{p.name}</span>
                  {p.note ? ` · ${p.note}` : ''}
                  <span className="block text-[11px] text-muted-fg">
                    {t('tools.last_talk', {
                      d: new Date(p.last).toLocaleDateString(i18n.language),
                    })}
                  </span>
                </span>
                <select
                  aria-label={`${t('tools.contact_circle')}: ${p.name}`}
                  value={p.stage}
                  onChange={(e) => change(i, { stage: Number(e.target.value) })}
                  className="min-h-10 max-w-40 rounded-lg border border-line bg-ink/60 px-2 text-xs text-white"
                >
                  {b.stages.map((s, k) => (
                    <option key={k} value={k} className="bg-ink">
                      {s}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={btn}
                  onClick={() => change(i, { last: new Date().toISOString() })}
                >
                  {t('tools.talked_today')}
                </button>
                <button
                  type="button"
                  onClick={() => setList(list.filter((_, k) => k !== i))}
                  aria-label={`${t('tools.delete_entry')}: ${p.name}`}
                  className="flex h-10 w-9 cursor-pointer items-center justify-center rounded text-muted-fg hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="mt-3 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* -------------------------------------------------------------------------------- playercard */

const CARD_FIELDS = [
  ['nick', 24],
  ['role', 40],
  ['game', 40],
  ['languages', 40],
  ['hours', 60],
  ['strength1', 60],
  ['strength2', 60],
  ['strength3', 60],
  ['improving', 80],
  ['result1', 70],
  ['result2', 70],
  ['link', 70],
] as const;
type CardData = Partial<Record<(typeof CARD_FIELDS)[number][0], string>> & { color?: number };
const COLORS = ['#a4ee65', '#5ad7e6', '#f5c94a', '#ff7a59'] as const;

/** Breaks a text into lines that fit; the last allowed line ends with an ellipsis if needed. */
export function wrapText(measure: (s: string) => number, text: string, max: number, lines: number) {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && measure(next) > max) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  const cut = out.slice(0, lines);
  const fit = (s: string, dots: boolean) => {
    let r = s;
    while (r && measure(dots ? `${r}…` : r) > max) {
      r = r.slice(0, -1);
      dots = true;
    }
    return dots ? `${r.trimEnd()}…` : r;
  };
  return cut.map((s, i) => fit(s, i === lines - 1 && out.length > lines));
}

const W = 1080;
const H = 1350;
function drawCard(
  g: CanvasRenderingContext2D,
  d: CardData,
  tr: (k: string) => string,
  photo: ImageBitmap | null,
) {
  const accent = COLORS[d.color ?? 0] ?? COLORS[0];
  const v = (k: (typeof CARD_FIELDS)[number][0]) => (d[k] ?? '').trim();
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    o: { w?: number; c?: string; m?: number; l?: number; f?: string } = {},
  ) => {
    g.font = `${o.w ?? 500} ${size}px ${o.f ?? "'IBM Plex Sans', system-ui, sans-serif"}`;
    g.fillStyle = o.c ?? '#ffffff';
    const ls = wrapText((q) => g.measureText(q).width, s, o.m ?? W - 160, o.l ?? 1);
    ls.forEach((line, i) => g.fillText(line, x, y + i * size * 1.28));
    return y + ls.length * size * 1.28;
  };
  const display = "'Chakra Petch', system-ui, sans-serif";
  g.textBaseline = 'top';
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#10161c');
  bg.addColorStop(1, '#070a0d');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.save();
  g.globalAlpha = 0.16;
  g.fillStyle = accent;
  g.beginPath();
  g.moveTo(W * 0.62, 0);
  g.lineTo(W, 0);
  g.lineTo(W, 460);
  g.closePath();
  g.fill();
  g.globalAlpha = 0.07;
  g.strokeStyle = '#ffffff';
  for (let x = -H; x < W; x += 54) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + H, H);
    g.stroke();
  }
  g.restore();
  g.fillStyle = accent;
  g.fillRect(0, 0, 18, H);

  // Photo or initial
  const cx0 = W - 210;
  const cy0 = 215;
  g.save();
  g.beginPath();
  g.arc(cx0, cy0, 130, 0, Math.PI * 2);
  g.closePath();
  g.fillStyle = '#1b242c';
  g.fill();
  g.clip();
  if (photo) {
    const s = Math.min(photo.width, photo.height);
    g.drawImage(
      photo,
      (photo.width - s) / 2,
      (photo.height - s) / 2,
      s,
      s,
      cx0 - 130,
      cy0 - 130,
      260,
      260,
    );
  } else {
    g.textAlign = 'center';
    text((v('nick') || '?').charAt(0).toUpperCase(), cx0, cy0 - 88, 150, {
      w: 700,
      c: accent,
      f: display,
    });
    g.textAlign = 'left';
  }
  g.restore();
  g.lineWidth = 8;
  g.strokeStyle = accent;
  g.beginPath();
  g.arc(cx0, cy0, 134, 0, Math.PI * 2);
  g.stroke();

  text(tr('tools.card_badge').toUpperCase(), 80, 84, 26, { w: 700, c: accent, m: 580 });
  let y = text(v('nick') || tr('tools.card_nick'), 80, 132, 92, {
    w: 700,
    f: display,
    m: 610,
    l: 2,
  });
  y = text(v('role') || tr('tools.card_role'), 80, y + 6, 40, {
    w: 600,
    c: '#d6dee6',
    m: 610,
    l: 2,
  });
  y = Math.max(y + 34, 410);

  const chips: [string, string][] = [
    [tr('tools.card_game'), v('game')],
    [tr('tools.card_languages'), v('languages')],
    [tr('tools.card_hours'), v('hours')],
  ];
  const cw = (W - 160 - 40) / 3;
  chips.forEach(([k, s], i) => {
    const x = 80 + i * (cw + 20);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.fillRect(x, y, cw, 142);
    g.fillStyle = accent;
    g.fillRect(x, y, cw, 4);
    text(k.toUpperCase(), x + 18, y + 20, 20, { w: 600, c: '#9fb0bf', m: cw - 36 });
    text(s || '—', x + 18, y + 54, 30, { w: 600, m: cw - 36, l: 2 });
  });
  y += 186;
  const title = (s: string) => {
    text(s.toUpperCase(), 80, y, 26, { w: 700, c: accent });
    y += 48;
  };
  const items = (l: string[]) => {
    for (const s of l) {
      g.fillStyle = accent;
      g.fillRect(80, y + 16, 14, 14);
      y = text(s, 116, y, 36, { w: 500, m: W - 200, l: 2 }) + 12;
    }
  };
  title(tr('tools.card_strengths'));
  items([v('strength1'), v('strength2'), v('strength3')].filter(Boolean));
  y += 22;
  title(tr('tools.card_improving'));
  items([v('improving')].filter(Boolean));
  y += 22;
  title(tr('tools.card_results'));
  items([v('result1'), v('result2')].filter(Boolean));

  g.fillStyle = accent;
  g.fillRect(80, H - 142, W - 160, 72);
  text(v('link') || tr('tools.card_link'), 108, H - 126, 34, { w: 700, c: '#0b0f14', m: W - 216 });
  text('GAMEPRO ACADEMY', 80, H - 50, 20, { w: 600, c: '#7d8b98' });
}

export function PlayerCardBlock({ b }: { b: Of<'playercard'> }) {
  const { t } = useTranslation();
  const [d, setD] = useLocal<CardData>(`gpa.tool.${b.id}`, {});
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const paint = () => {
      const g = live ? ref.current?.getContext?.('2d') : null;
      if (g) drawCard(g, d, t, photo);
    };
    paint();
    // Draw again once the site fonts are in.
    void document.fonts?.ready.then(paint);
    return () => {
      live = false;
    };
  }, [d, photo, t]);
  return (
    <div className={box} data-tool="playercard">
      <p className="hud-label text-lime-brand">
        <IdCard className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <div className="mt-4 grid items-start gap-6 md:grid-cols-2">
        <div className="grid grid-cols-2 gap-3">
          {CARD_FIELDS.map(([k, max]) => (
            <label
              key={k}
              className={cx(
                'text-sm text-white/85',
                !['nick', 'role', 'game', 'languages'].includes(k) && 'col-span-2',
              )}
            >
              {t(`tools.card_${k}`)}
              <input
                value={d[k] ?? ''}
                maxLength={max}
                placeholder={t(`tools.card_${k}_ph`)}
                onChange={(e) => setD({ ...d, [k]: e.target.value })}
                className={field}
              />
            </label>
          ))}
          <div className="col-span-2 flex flex-wrap items-center gap-2">
            {COLORS.map((c, i) => (
              <button
                key={c}
                type="button"
                aria-label={t('tools.card_color', { n: i + 1 })}
                aria-pressed={(d.color ?? 0) === i}
                onClick={() => setD({ ...d, color: i })}
                className={cx(
                  'h-9 w-9 cursor-pointer rounded-full border-2',
                  (d.color ?? 0) === i ? 'border-white' : 'border-transparent',
                )}
                style={{ background: c }}
              />
            ))}
            <label className={cx(btn, 'ml-auto focus-within:border-lime-brand')}>
              <ImagePlus className="h-4 w-4" /> {t('tools.card_photo')}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void createImageBitmap(f).then(setPhoto, () => setPhoto(null));
                }}
              />
            </label>
          </div>
        </div>
        <div>
          <canvas
            ref={ref}
            width={W}
            height={H}
            role="img"
            aria-label={`${b.title}: ${d.nick ?? ''}`}
            className="mx-auto w-full max-w-md rounded-xl border border-line"
          />
          <button
            type="button"
            className={cx(primary, 'mx-auto mt-4 flex')}
            onClick={() =>
              ref.current?.toBlob(
                (x) =>
                  x &&
                  download(`${b.id}-${(d.nick ?? 'gamepro').replace(/[^\p{L}\d]+/gu, '-')}.png`, x),
                'image/png',
              )
            }
          >
            <Download className="h-4 w-4" /> {t('tools.card_download')}
          </button>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-fg">{t('tools.card_private')}</p>
    </div>
  );
}
