import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Calculator,
  Download,
  FileSignature,
  ImagePlus,
  Newspaper,
  Plus,
  RotateCcw,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { LessonBlock } from '@gamepro/shared';
import { cx } from '../ui';
import { wrapText } from './CommunityTools';
import { box, btn, download, field, primary } from './toolKit';
import { useLocal } from './useLocal';

type Of<T extends LessonBlock['type']> = Extract<LessonBlock, { type: T }>;

/** Number typed by a student: accepts "1.234,5", "1,234.5" and "1234". Never negative. */
export function num(s: string | undefined) {
  let v = (s ?? '').replace(/[^\d.,]/g, '');
  const last = Math.max(v.lastIndexOf(','), v.lastIndexOf('.'));
  if (last >= 0) {
    // Three digits after the only kind of separator is a thousands separator, not decimals.
    const both = v.includes(',') && v.includes('.');
    const decimals = v.length - last - 1;
    v =
      decimals === 3 && !both
        ? v.replace(/[.,]/g, '')
        : `${v.slice(0, last).replace(/[.,]/g, '')}.${v.slice(last + 1)}`;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

const CURRENCIES = ['BRL', 'EUR', 'USD'] as const;
type Currency = (typeof CURRENCIES)[number];
const defaultCurrency = (lang: string): Currency =>
  lang === 'pt-BR' ? 'BRL' : lang === 'en' ? 'USD' : 'EUR';
const money = (n: number, c: Currency, lang: string) =>
  new Intl.NumberFormat(lang, { style: 'currency', currency: c, maximumFractionDigits: 0 }).format(
    n,
  );

function CurrencyPicker({ value, onChange }: { value: Currency; onChange: (c: Currency) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex gap-2" role="group" aria-label={t('tools.currency')}>
      {CURRENCIES.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={cx(btn, value === c && 'border-lime-brand bg-lime-brand/10')}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------------------------------------------------------- mediakit */

const KIT = [
  ['name', 28],
  ['tagline', 90],
  ['about', 220],
  ['m1', 14],
  ['m1l', 40],
  ['m2', 14],
  ['m2l', 40],
  ['m3', 14],
  ['m3l', 40],
  ['m4', 14],
  ['m4l', 40],
  ['audience', 180],
  ['r1', 80],
  ['r2', 80],
  ['r3', 80],
  ['o1', 80],
  ['o2', 80],
  ['o3', 80],
  ['contact', 70],
] as const;
type KitKey = (typeof KIT)[number][0];
type KitData = Partial<Record<KitKey, string>> & { color?: number };
const COLORS = ['#a4ee65', '#5ad7e6', '#f5c94a', '#ff7a59'] as const;
const W = 1240;
const H = 1754;

function drawKit(
  g: CanvasRenderingContext2D,
  d: KitData,
  tr: (k: string) => string,
  photo: ImageBitmap | null,
) {
  const accent = COLORS[d.color ?? 0] ?? COLORS[0];
  const v = (k: KitKey) => (d[k] ?? '').trim();
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    o: { w?: number; c?: string; m?: number; l?: number; f?: string } = {},
  ) => {
    g.font = `${o.w ?? 500} ${size}px ${o.f ?? "'IBM Plex Sans', system-ui, sans-serif"}`;
    g.fillStyle = o.c ?? '#ffffff';
    const ls = wrapText((q) => g.measureText(q).width, s, o.m ?? W - 180, o.l ?? 1);
    ls.forEach((line, i) => g.fillText(line, x, y + i * size * 1.3));
    return y + ls.length * size * 1.3;
  };
  const display = "'Chakra Petch', system-ui, sans-serif";
  g.textBaseline = 'top';
  g.fillStyle = '#0a0e12';
  g.fillRect(0, 0, W, H);

  // Header band with the photo on the right
  const head = 500;
  const band = g.createLinearGradient(0, 0, W, head);
  band.addColorStop(0, '#182129');
  band.addColorStop(1, '#0d1318');
  g.fillStyle = band;
  g.fillRect(0, 0, W, head);
  g.save();
  g.beginPath();
  g.moveTo(W - 430, 0);
  g.lineTo(W, 0);
  g.lineTo(W, head);
  g.lineTo(W - 530, head);
  g.closePath();
  g.clip();
  g.fillStyle = '#1d2831';
  g.fillRect(W - 530, 0, 530, head);
  if (photo) {
    const s = Math.max(530 / photo.width, head / photo.height);
    g.drawImage(
      photo,
      W - 265 - (photo.width * s) / 2,
      (head - photo.height * s) / 2,
      photo.width * s,
      photo.height * s,
    );
  } else {
    g.globalAlpha = 0.9;
    g.textAlign = 'center';
    text((v('name') || '?').charAt(0).toUpperCase(), W - 235, 95, 260, {
      w: 700,
      c: accent,
      f: display,
    });
    g.textAlign = 'left';
  }
  g.restore();
  g.strokeStyle = accent;
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(W - 430, 0);
  g.lineTo(W - 530, head);
  g.stroke();
  g.fillStyle = accent;
  g.fillRect(0, head, W, 8);

  const left = W - 90 - 560;
  text(tr('tools.kit_badge').toUpperCase(), 90, 70, 26, { w: 700, c: accent });
  let y = text(v('name') || tr('tools.kit_name_ph'), 90, 116, 82, {
    w: 700,
    f: display,
    m: left,
    l: 2,
  });
  text(v('tagline') || tr('tools.kit_tagline_ph'), 90, y + 10, 34, {
    w: 500,
    c: '#d6dee6',
    m: left,
    l: 4,
  });

  // Four numbers
  y = head + 48;
  const cw = (W - 180 - 60) / 4;
  (['m1', 'm2', 'm3', 'm4'] as const).forEach((k, i) => {
    const x = 90 + i * (cw + 20);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.fillRect(x, y, cw, 188);
    g.fillStyle = accent;
    g.fillRect(x, y, cw, 5);
    text(v(k) || '-', x + 20, y + 28, 58, { w: 700, f: display, m: cw - 40 });
    text(v(`${k}l`) || tr(`tools.kit_${k}l_ph`), x + 20, y + 112, 23, {
      c: '#aebcc8',
      m: cw - 36,
      l: 2,
    });
  });
  y += 236;
  const title = (s: string, x = 90) =>
    text(s.toUpperCase(), x, y, 25, { w: 700, c: accent, m: (W - 240) / 2 });
  const col = (W - 240) / 2;
  const right = 90 + col + 60;
  title(tr('tools.kit_about'));
  title(tr('tools.kit_audience'), right);
  const a = text(v('about') || tr('tools.kit_about_ph'), 90, y + 46, 28, { m: col, l: 7 });
  const b = text(v('audience') || tr('tools.kit_audience_ph'), right, y + 46, 28, { m: col, l: 7 });
  y = Math.max(a, b) + 44;
  const list = (keys: KitKey[], x: number) => {
    let z = y + 48;
    for (const k of keys) {
      const s = v(k);
      if (!s) continue;
      g.fillStyle = accent;
      g.fillRect(x, z + 13, 12, 12);
      z = text(s, x + 30, z, 28, { m: col - 30, l: 3 }) + 12;
    }
    return z;
  };
  title(tr('tools.kit_results'));
  title(tr('tools.kit_offers'), right);
  list(['r1', 'r2', 'r3'], 90);
  list(['o1', 'o2', 'o3'], right);

  g.fillStyle = accent;
  g.fillRect(90, H - 170, W - 180, 84);
  text(v('contact') || tr('tools.kit_contact_ph'), 124, H - 150, 36, {
    w: 700,
    c: '#0b0f14',
    m: W - 250,
  });
  text('GAMEPRO ACADEMY', 90, H - 56, 20, { w: 600, c: '#7d8b98' });
}

export function MediaKitBlock({ b }: { b: Of<'mediakit'> }) {
  const { t } = useTranslation();
  const [d, setD] = useLocal<KitData>(`gpa.tool.${b.id}`, {});
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const paint = () => {
      const g = live ? ref.current?.getContext?.('2d') : null;
      if (g) drawKit(g, d, t, photo);
    };
    paint();
    void document.fonts?.ready.then(paint);
    return () => {
      live = false;
    };
  }, [d, photo, t]);
  const long = ['about', 'audience', 'tagline'];
  const half = /^m\dl?$/;
  return (
    <div className={box} data-tool="mediakit">
      <p className="hud-label text-lime-brand">
        <Newspaper className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <div className="mt-4 grid items-start gap-6 md:grid-cols-2">
        <div className="grid grid-cols-2 gap-3">
          {KIT.map(([k, max]) => (
            <label
              key={k}
              className={cx('min-w-0 text-sm text-white/85', !half.test(k) && 'col-span-2')}
            >
              {t(`tools.kit_${k}`)}
              {long.includes(k) ? (
                <textarea
                  rows={2}
                  value={d[k] ?? ''}
                  maxLength={max}
                  placeholder={t(`tools.kit_${k}_ph`)}
                  onChange={(e) => setD({ ...d, [k]: e.target.value })}
                  className={cx(field, 'resize-y py-2 leading-relaxed')}
                />
              ) : (
                <input
                  value={d[k] ?? ''}
                  maxLength={max}
                  placeholder={t(`tools.kit_${k}_ph`)}
                  onChange={(e) => setD({ ...d, [k]: e.target.value })}
                  className={field}
                />
              )}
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
        <div className="md:sticky md:top-24">
          <canvas
            ref={ref}
            width={W}
            height={H}
            role="img"
            aria-label={`${b.title}: ${d.name ?? ''}`}
            className="mx-auto w-full max-w-md rounded-xl border border-line"
          />
          <button
            type="button"
            className={cx(primary, 'mx-auto mt-4 flex')}
            onClick={() =>
              ref.current?.toBlob(
                (x) =>
                  x &&
                  download(
                    `media-kit-${(d.name ?? 'gamepro').replace(/[^\p{L}\d]+/gu, '-')}.png`,
                    x,
                  ),
                'image/png',
              )
            }
          >
            <Download className="h-4 w-4" /> {t('tools.kit_download')}
          </button>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-fg">{t('tools.kit_private')}</p>
    </div>
  );
}

/* ---------------------------------------------------------------------------------- pricing */

interface PriceData {
  currency?: Currency;
  viewers?: string;
  rate?: string;
  hours?: string;
  views?: string;
  cpm?: string;
  videos?: string;
  work?: string;
  floor?: string;
  exclusive?: boolean;
  usage?: boolean;
  rush?: boolean;
}
const EXTRAS = [
  ['exclusive', 0.3],
  ['usage', 0.4],
  ['rush', 0.2],
] as const;

/** Audience value or hours worked, whichever is higher, plus the chosen extras. */
export function priceOf(d: PriceData) {
  const live = num(d.viewers) * num(d.rate) * num(d.hours);
  const video = (num(d.views) / 1000) * num(d.cpm) * num(d.videos);
  const floor = num(d.work) * num(d.floor);
  const base = Math.max(live + video, floor);
  const extra = EXTRAS.reduce((n, [k, p]) => n + (d[k] ? p : 0), 0);
  const mid = base * (1 + extra);
  return { live, video, floor, base, extra, low: mid * 0.85, mid, high: mid * 1.25 };
}

export function PricingBlock({ b }: { b: Of<'pricing'> }) {
  const { t, i18n } = useTranslation();
  const [d, setD] = useLocal<PriceData>(`gpa.tool.${b.id}`, {});
  const cur = d.currency ?? defaultCurrency(i18n.language);
  const r = priceOf(d);
  const show = (n: number) => money(n, cur, i18n.language);
  const input = (
    k: 'viewers' | 'rate' | 'hours' | 'views' | 'cpm' | 'videos' | 'work' | 'floor',
  ) => (
    <label key={k} className="text-sm text-white/85">
      {t(`tools.price_${k}`)}
      <input
        inputMode="decimal"
        value={d[k] ?? ''}
        maxLength={12}
        placeholder="0"
        onChange={(e) => setD({ ...d, [k]: e.target.value })}
        className={field}
      />
    </label>
  );
  const part = (label: string, n: number, on: boolean) => (
    <li className={cx('flex justify-between gap-3 py-1.5', !on && 'text-white/50')}>
      <span>{label}</span>
      <span className="font-mono tabular-nums">{show(n)}</span>
    </li>
  );
  const audience = r.live + r.video >= r.floor;
  return (
    <div className={box} data-tool="pricing">
      <p className="hud-label text-lime-brand">
        <Calculator className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <div className="mt-4">
        <CurrencyPicker value={cur} onChange={(currency) => setD({ ...d, currency })} />
      </div>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {(
            [
              ['live', ['viewers', 'rate', 'hours']],
              ['video', ['views', 'cpm', 'videos']],
              ['floor', ['work', 'floor']],
            ] as const
          ).map(([g, keys]) => (
            <fieldset key={g} className="rounded-lg border border-line/60 p-3">
              <legend className="px-1.5 text-xs font-semibold text-side-t">
                {t(`tools.price_group_${g}`)}
              </legend>
              <div className="grid items-end gap-3 sm:grid-cols-3">{keys.map((k) => input(k))}</div>
            </fieldset>
          ))}
          <fieldset className="rounded-lg border border-line/60 p-3">
            <legend className="px-1.5 text-xs font-semibold text-side-t">
              {t('tools.price_extras')}
            </legend>
            {EXTRAS.map(([k, p]) => (
              <label
                key={k}
                className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-white/90"
              >
                <input
                  type="checkbox"
                  checked={Boolean(d[k])}
                  onChange={(e) => setD({ ...d, [k]: e.target.checked })}
                  className="h-4 w-4 accent-[var(--color-lime-brand)]"
                />
                <span className="flex-1">{t(`tools.price_${k}`)}</span>
                <span className="font-mono text-xs text-lime-brand">+{p * 100}%</span>
              </label>
            ))}
          </fieldset>
        </div>
        <div className="rounded-lg border border-line/60 bg-ink/50 p-4" aria-live="polite">
          {r.mid > 0 ? (
            <>
              <p className="text-xs text-white/75">{t('tools.price_range')}</p>
              <p className="mt-1 break-words font-display text-2xl font-bold text-lime-brand sm:text-3xl">
                {show(r.low)} - {show(r.high)}
              </p>
              <ul className="mt-4 divide-y divide-white/5 text-sm text-white/90">
                {part(t('tools.price_group_live'), r.live, audience)}
                {part(t('tools.price_group_video'), r.video, audience)}
                {part(t('tools.price_group_floor'), r.floor, !audience)}
                {part(t('tools.price_extras'), r.base * r.extra, true)}
              </ul>
              <p className="mt-3 text-sm leading-relaxed text-white/85">
                {t(audience ? 'tools.price_by_audience' : 'tools.price_by_floor')}
              </p>
              <p className="mt-5 text-xs font-semibold text-side-t">{t('tools.price_options')}</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([0.5, 1, 1.8] as const).map((k, i) => (
                  <div
                    key={k}
                    className={cx(
                      'rounded-lg border p-2.5 text-center',
                      i === 1 ? 'border-lime-brand bg-lime-brand/10' : 'border-line',
                    )}
                  >
                    <p className="text-xs text-white/75">{t(`tools.price_option_${i + 1}`)}</p>
                    <p className="mt-1 break-words font-mono text-sm font-semibold tabular-nums text-white">
                      {show(r.mid * k)}
                    </p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-white/70">
                {t('tools.price_options_note')}
              </p>
            </>
          ) : (
            <p className="text-sm leading-relaxed text-white/80">{t('tools.price_empty')}</p>
          )}
          {Object.keys(d).length ? (
            <button
              type="button"
              className={cx(btn, 'mt-4')}
              onClick={() => setD({ currency: cur })}
            >
              <RotateCcw className="h-4 w-4" /> {t('tools.clear')}
            </button>
          ) : null}
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* ----------------------------------------------------------------------------------- budget */

interface BudgetData {
  currency?: Currency;
  income: { label: string; value: number }[];
  split: number[];
  cost: string;
  saved: string;
}
const POT_COLORS = [
  'var(--color-warning)',
  'var(--color-side-t)',
  'var(--color-lime-brand)',
  'var(--color-context)',
  '#b79bff',
];

export function BudgetBlock({ b }: { b: Of<'budget'> }) {
  const { t, i18n } = useTranslation();
  const start = b.pots.map((p) => p.percent);
  const [raw, setD] = useLocal<BudgetData>(`gpa.tool.${b.id}`, {
    income: [],
    split: start,
    cost: '',
    saved: '',
  });
  const d = raw.split.length === start.length ? raw : { ...raw, split: start };
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const cur = d.currency ?? defaultCurrency(i18n.language);
  const show = (n: number) => money(n, cur, i18n.language);
  const total = d.income.reduce((n, x) => n + x.value, 0);
  const sum = d.split.reduce((n, x) => n + x, 0);
  const cost = num(d.cost);
  const months = cost > 0 ? num(d.saved) / cost : 0;
  return (
    <div className={box} data-tool="budget">
      <p className="hud-label text-lime-brand">
        <Wallet className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <div className="mt-4">
        <CurrencyPicker value={cur} onChange={(currency) => setD({ ...d, currency })} />
      </div>
      <form
        className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_9rem_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const v = num(value);
          if (!v || d.income.length >= 20) return;
          setD({
            ...d,
            income: [...d.income, { label: label.trim() || t('tools.budget_income'), value: v }],
          });
          setLabel('');
          setValue('');
        }}
      >
        <label className="text-sm text-white/85">
          {t('tools.budget_from')}
          <input
            value={label}
            maxLength={60}
            placeholder={t('tools.budget_from_ph')}
            onChange={(e) => setLabel(e.target.value)}
            className={field}
          />
        </label>
        <label className="text-sm text-white/85">
          {t('tools.budget_value')}
          <input
            inputMode="decimal"
            value={value}
            maxLength={12}
            placeholder="0"
            onChange={(e) => setValue(e.target.value)}
            className={field}
          />
        </label>
        <button type="submit" className={primary} disabled={!num(value)}>
          <Plus className="h-4 w-4" /> {t('tools.budget_add')}
        </button>
      </form>
      {d.income.length ? (
        <ul className="mt-3 divide-y divide-white/5 text-sm">
          {d.income.map((x, i) => (
            <li key={i} className="flex items-center gap-3 py-1.5 text-white/90">
              <span className="min-w-0 flex-1 break-words">{x.label}</span>
              <span className="font-mono tabular-nums">{show(x.value)}</span>
              <button
                type="button"
                aria-label={`${t('tools.delete_entry')}: ${x.label}`}
                onClick={() => setD({ ...d, income: d.income.filter((_, k) => k !== i) })}
                className="flex h-10 w-9 cursor-pointer items-center justify-center rounded text-muted-fg hover:text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-3 text-sm text-white" aria-live="polite">
        {t('tools.budget_total')}{' '}
        <strong className="font-mono tabular-nums text-lime-brand">{show(total)}</strong>
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {b.pots.map((p, i) => {
          const share = d.split[i] ?? 0;
          const color = POT_COLORS[i % POT_COLORS.length];
          return (
            <div key={i} className="flex flex-col rounded-lg border border-line/60 bg-ink/40 p-3">
              <div
                className="relative mx-auto h-24 w-20 overflow-hidden rounded-b-2xl rounded-t-md border-2 border-white/25"
                aria-hidden="true"
              >
                <div
                  className="absolute inset-x-0 bottom-0 opacity-80 transition-[height] duration-500"
                  style={{ height: `${Math.min(100, share * 1.6)}%`, background: color }}
                />
              </div>
              <p className="mt-2 text-center text-sm font-semibold text-white">{p.label}</p>
              <p className="text-center font-mono text-sm tabular-nums" style={{ color }}>
                {show((total * share) / 100)}
              </p>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={share}
                aria-label={`${p.label} (%)`}
                onChange={(e) =>
                  setD({
                    ...d,
                    split: d.split.map((x, k) => (k === i ? Number(e.target.value) : x)),
                  })
                }
                className="mt-1 h-8 w-full cursor-pointer accent-[var(--color-lime-brand)]"
              />
              <p className="text-center font-mono text-xs text-white/80">{share}%</p>
              <p className="mt-2 text-xs leading-relaxed text-white/70">{p.tip}</p>
            </div>
          );
        })}
      </div>
      <p
        className={cx('mt-3 text-sm', sum === 100 ? 'text-lime-brand' : 'text-warning')}
        aria-live="polite"
      >
        {sum === 100
          ? t('tools.budget_ok')
          : sum < 100
            ? t('tools.budget_missing', { n: 100 - sum })
            : t('tools.budget_over', { n: sum - 100 })}
      </p>
      <div className="mt-5 grid items-end gap-3 rounded-lg border border-line/60 p-3 sm:grid-cols-3">
        <label className="text-sm text-white/85">
          {t('tools.budget_cost')}
          <input
            inputMode="decimal"
            value={d.cost}
            maxLength={12}
            placeholder="0"
            onChange={(e) => setD({ ...d, cost: e.target.value })}
            className={field}
          />
        </label>
        <label className="text-sm text-white/85">
          {t('tools.budget_saved')}
          <input
            inputMode="decimal"
            value={d.saved}
            maxLength={12}
            placeholder="0"
            onChange={(e) => setD({ ...d, saved: e.target.value })}
            className={field}
          />
        </label>
        <p className="text-sm text-white/90" aria-live="polite">
          {cost > 0 ? (
            <>
              <strong className="block font-display text-2xl text-lime-brand">
                {months.toLocaleString(i18n.language, { maximumFractionDigits: 1 })}
              </strong>
              {t('tools.budget_months')}
            </>
          ) : (
            t('tools.budget_months_empty')
          )}
        </p>
      </div>
      <p className="mt-3 text-xs text-muted-fg">{t('blocks.saved_locally')}</p>
    </div>
  );
}

/* --------------------------------------------------------------------------------- contract */

const RISK = [
  { on: 'border-lime-brand bg-lime-brand/20', bar: 'border-l-lime-brand', text: 'text-lime-brand' },
  { on: 'border-warning bg-warning/20', bar: 'border-l-warning', text: 'text-warning' },
  { on: 'border-danger bg-danger/20', bar: 'border-l-danger', text: 'text-danger' },
] as const;

export function ContractBlock({ b }: { b: Of<'contract'> }) {
  const { t } = useTranslation();
  const [marks, setMarks] = useState<(number | undefined)[]>([]);
  const [done, setDone] = useState(false);
  const n = b.clauses.length;
  const marked = b.clauses.filter((_, i) => marks[i] !== undefined).length;
  const right = b.clauses.filter((c, i) => marks[i] === c.risk).length;
  const traps = b.clauses.filter((c) => c.risk === 2).length;
  const found = b.clauses.filter((c, i) => c.risk === 2 && marks[i] === 2).length;
  return (
    <div className={box} data-tool="contract">
      <p className="hud-label text-warning">
        <FileSignature className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <div className="mt-4 rounded-lg bg-[#f3f1ea] p-4 text-[#1d2329] shadow-lg sm:p-6">
        <p className="border-b border-black/15 pb-3 text-center font-display text-lg font-bold">
          {b.doc}
        </p>
        <ol className="mt-4 space-y-4">
          {b.clauses.map((c, i) => {
            const m = marks[i];
            const look = done ? RISK[c.risk as 0 | 1 | 2] : undefined;
            return (
              <li key={i} className={cx('border-l-4 pl-3', look ? look.bar : 'border-l-black/15')}>
                <p className="text-sm font-bold">{c.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed">{c.text}</p>
                <div
                  className="mt-2 grid grid-cols-3 gap-2 sm:max-w-md"
                  role="group"
                  aria-label={c.title}
                >
                  {RISK.map((r, k) => (
                    <button
                      key={k}
                      type="button"
                      disabled={done}
                      aria-pressed={m === k}
                      onClick={() => {
                        const next = b.clauses.map((_, j) => marks[j]);
                        next[i] = k;
                        setMarks(next);
                      }}
                      className={cx(
                        'min-h-10 cursor-pointer rounded-lg border px-1.5 text-xs font-semibold transition disabled:cursor-default',
                        m === k ? `${r.on} text-black` : 'border-black/20 bg-white text-black/75',
                      )}
                    >
                      {t(`tools.risk_${k}`)}
                    </button>
                  ))}
                </div>
                {done ? (
                  <div className="lb-pop mt-2 rounded-lg bg-graphite p-3 text-sm leading-relaxed text-white/90">
                    <p>
                      <strong className={RISK[c.risk as 0 | 1 | 2].text}>
                        {t(`tools.risk_${c.risk}`)}.
                      </strong>{' '}
                      {c.why}
                    </p>
                    <p className="mt-1.5">
                      <strong className="text-side-t">{t('tools.risk_fix')}</strong> {c.fix}
                    </p>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="mt-4" aria-live="polite">
        {done ? (
          <>
            <p className="font-display text-2xl font-bold text-lime-brand">
              {right}/{n}
            </p>
            <p className="mt-1 text-sm text-white/90">
              {t('tools.risk_traps', { a: found, b: traps })}
            </p>
            <button
              type="button"
              className={cx(btn, 'mt-3')}
              onClick={() => {
                setMarks([]);
                setDone(false);
              }}
            >
              <RotateCcw className="h-4 w-4" /> {t('tools.try_again')}
            </button>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={primary}
              disabled={marked < n}
              onClick={() => setDone(true)}
            >
              {t('tools.risk_review')}
            </button>
            <span className="text-sm text-white/75">
              {t('tools.risk_progress', { a: marked, b: n })}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------- scoreboard */

interface Month {
  month: string; // yyyy-mm
  v: (number | null)[];
}

export function ScoreboardBlock({ b }: { b: Of<'scoreboard'> }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useLocal<Month[]>(`gpa.tool.${b.id}`, []);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [vals, setVals] = useState<string[]>([]);
  const [at, setAt] = useState(0);
  const name = (m: string) =>
    new Date(`${m}-15T12:00:00Z`).toLocaleDateString(i18n.language, {
      month: 'short',
      year: '2-digit',
    });
  const fmt = (n: number) => n.toLocaleString(i18n.language, { maximumFractionDigits: 1 });
  const pts = rows.flatMap((r) => {
    const v = r.v[at];
    return typeof v === 'number' ? [{ m: r.month, v }] : [];
  });
  const max = Math.max(1, ...pts.map((p) => p.v));
  const x = (i: number) => (pts.length < 2 ? 160 : 24 + (i * 272) / (pts.length - 1));
  const y = (v: number) => 112 - (v / max) * 84;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const ready = b.metrics.some((_, i) => (vals[i] ?? '').trim() !== '');
  return (
    <div className={box} data-tool="scoreboard">
      <p className="hud-label text-lime-brand">
        <TrendingUp className="mr-1 inline h-3.5 w-3.5" />
        {b.title}
      </p>
      {b.hint ? <p className="mt-2 text-sm text-white/75">{b.hint}</p> : null}
      <form
        className="mt-4 grid grid-cols-2 items-end gap-3 lg:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
          const v = b.metrics.map((_, i) => ((vals[i] ?? '').trim() ? num(vals[i]) : null));
          setRows(
            [...rows.filter((r) => r.month !== month), { month, v }]
              .sort((p, q) => p.month.localeCompare(q.month))
              .slice(-24),
          );
          setVals([]);
        }}
      >
        <label className="text-sm text-white/85">
          {t('tools.score_month')}
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={cx(field, '[color-scheme:dark]')}
          />
        </label>
        {b.metrics.map((m, i) => (
          <label key={i} className="text-sm text-white/85">
            {m.label}
            <input
              inputMode="decimal"
              value={vals[i] ?? ''}
              maxLength={12}
              placeholder={m.hint}
              onChange={(e) =>
                setVals(b.metrics.map((_, k) => (k === i ? e.target.value : (vals[k] ?? ''))))
              }
              className={field}
            />
          </label>
        ))}
        <button type="submit" className={cx(primary, 'col-span-2 lg:col-span-1')} disabled={!ready}>
          <Plus className="h-4 w-4" /> {t('tools.score_add')}
        </button>
      </form>
      {rows.length ? (
        <>
          <div
            className="mt-5 flex flex-wrap gap-2"
            role="group"
            aria-label={t('tools.score_metric')}
          >
            {b.metrics.map((m, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={at === i}
                onClick={() => setAt(i)}
                className={cx(btn, at === i && 'border-lime-brand bg-lime-brand/10')}
              >
                {m.label}
              </button>
            ))}
          </div>
          <svg viewBox="0 0 320 136" className="mt-3 w-full max-w-2xl" aria-hidden="true">
            <line x1="16" x2="304" y1="112" y2="112" stroke="var(--color-line-strong)" />
            <polyline
              points={pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')}
              fill="none"
              stroke="var(--color-lime-brand)"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {pts.map((p, i) => (
              <g key={p.m}>
                <circle cx={x(i)} cy={y(p.v)} r="4" fill="var(--color-lime-brand)" />
                {pts.length <= 8 || i === 0 || i === pts.length - 1 ? (
                  <>
                    <text x={x(i)} y={y(p.v) - 8} textAnchor="middle" fontSize="9" fill="white">
                      {fmt(p.v)}
                    </text>
                    <text
                      x={x(i)}
                      y="126"
                      textAnchor="middle"
                      fontSize="8"
                      fill="var(--color-muted-fg)"
                    >
                      {name(p.m)}
                    </text>
                  </>
                ) : null}
              </g>
            ))}
          </svg>
          <p className="text-sm text-white/90" aria-live="polite">
            {first && last && pts.length > 1
              ? t('tools.score_trend', {
                  a: fmt(first.v),
                  b: fmt(last.v),
                  m1: name(first.m),
                  m2: name(last.m),
                })
              : t('tools.score_need')}
          </p>
          <ul className="mt-3 divide-y divide-white/5 text-sm">
            {rows.map((r) => (
              <li key={r.month} className="flex items-center gap-3 py-1.5">
                <span className="w-20 shrink-0 font-medium text-white">{name(r.month)}</span>
                <span className="min-w-0 flex-1 text-xs leading-relaxed text-white/75">
                  {b.metrics
                    .map((m, i) => {
                      const v = r.v[i];
                      return typeof v === 'number' ? `${m.label}: ${fmt(v)}` : '';
                    })
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <button
                  type="button"
                  aria-label={`${t('tools.delete_entry')}: ${name(r.month)}`}
                  onClick={() => setRows(rows.filter((q) => q.month !== r.month))}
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
