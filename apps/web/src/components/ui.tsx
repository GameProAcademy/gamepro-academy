import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { MapScene } from './vgl/MapScene';
import { HudLabel } from './vgl/TacticalBackdrop';
import type { MapId } from '../lib/cs2/assets';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'outline' | 'ghost' | 'danger';
/* Same variant set and shapes as the CS2 PRO shadcn button (see components/auth/AuthKit.tsx). */
const variants: Record<Variant, string> = {
  primary: 'bg-lime-brand text-ink shadow hover:bg-lime-brand/90',
  outline: 'border border-line bg-ink shadow-sm hover:bg-slate-panel hover:text-white',
  ghost: 'hover:bg-slate-panel hover:text-white',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
};

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-lime-brand [&_svg]:size-4 [&_svg]:shrink-0',
        variants[variant],
        className,
      )}
    />
  );
}

export function Field({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  return (
    <label className="block space-y-2 text-sm">
      <span className="block font-medium leading-none">{label}</span>
      <input {...props} aria-invalid={Boolean(error)} className={INPUT} />
      {hint && !error && <span className="block text-xs text-muted-fg">{hint}</span>}
      {error && <span className="block text-xs text-danger">{error}</span>}
    </label>
  );
}

/** CS2 PRO input shape (h-9 equivalent, rounded-md, line border, lime focus ring). */
export const INPUT =
  'flex min-h-10 w-full rounded-md border border-line bg-transparent px-3 py-1 text-base shadow-sm transition-colors placeholder:text-muted-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-lime-brand disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger md:text-sm';

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(INPUT, 'bg-graphite pr-8', className)} />;
}

export function TextArea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(INPUT, 'min-h-24 py-2', className)} />;
}

/**
 * Page header in the CS2 language: map art banner, HUD eyebrow, display title, subtitle, actions.
 * Decorative art is aria-hidden; the title is the page's single h1.
 */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  map,
  actions,
  leading,
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  map?: MapId;
  actions?: ReactNode;
  /** Shown before the title block (e.g. the user's photo on the profile). */
  leading?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header
      data-page-header
      className="relative mb-8 overflow-hidden rounded-2xl border border-line/70 bg-graphite/60 px-5 py-7 shadow-[var(--shadow-card)] sm:px-8"
    >
      {map ? <MapScene map={map} strength={0.5} /> : null}
      <div className="grid-backdrop pointer-events-none absolute inset-0 opacity-25" aria-hidden />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 max-w-3xl items-center gap-5">
          {leading}
          <div className="min-w-0">
            {eyebrow ? <HudLabel>{eyebrow}</HudLabel> : null}
            <h1 className="mt-2 font-display text-2xl font-bold uppercase tracking-tight text-white sm:text-3xl">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-2 text-sm leading-relaxed text-muted-fg">{subtitle}</p>
            ) : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children ? <div className="relative mt-5">{children}</div> : null}
    </header>
  );
}

/** Numeric tile (HUD style) with an optional decorative CS2 icon. */
export function StatTile({
  label,
  value,
  icon,
  accent = 'text-lime-brand',
}: {
  label: string;
  value: ReactNode;
  icon?: string;
  accent?: string;
}) {
  return (
    <div className="surface-panel relative overflow-hidden rounded-xl border border-line p-5">
      {icon ? (
        <img
          src={icon}
          alt=""
          aria-hidden
          className="pointer-events-none absolute -right-2 -bottom-2 h-16 w-auto opacity-15 invert"
        />
      ) : null}
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-fg">{label}</p>
      <p className={cx('mt-2 font-display text-3xl font-bold tabular-nums', accent)}>{value}</p>
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'lime' | 'warning' | 'danger' | 'context';
}) {
  const tones = {
    neutral: 'border-line text-muted-fg',
    lime: 'border-lime-brand/40 bg-lime-brand/10 text-lime-brand',
    warning: 'border-warning/40 bg-warning/10 text-warning',
    danger: 'border-danger/40 bg-danger/10 text-danger',
    context: 'border-context/40 bg-context/10 text-context',
  } as const;
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.12em]',
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        'surface-panel rounded-xl border border-line p-5 shadow-[var(--shadow-card)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-3 py-10 font-mono text-xs uppercase tracking-[0.18em] text-muted-fg"
    >
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-lime-brand border-t-transparent" />
      {label}
    </div>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={label}
        className="h-1.5 overflow-hidden rounded-full bg-slate-panel"
      >
        <div className="h-full bg-lime-brand transition-all" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-fg">
        {label}
      </p>
    </div>
  );
}
