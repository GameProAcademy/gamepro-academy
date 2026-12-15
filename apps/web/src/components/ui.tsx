import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'outline' | 'ghost' | 'danger';
const variants: Record<Variant, string> = {
  primary: 'bg-lime-brand text-ink hover:bg-lime-brand-hover font-semibold',
  outline: 'border border-line-strong hover:border-lime-brand/70 hover:text-lime-brand',
  ghost: 'hover:bg-white/5',
  danger: 'border border-red-500/40 text-red-300 hover:bg-red-500/10',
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
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-brand',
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
    <label className="block text-sm">
      <span className="mb-1 block text-white/80">{label}</span>
      <input
        {...props}
        aria-invalid={Boolean(error)}
        className="min-h-11 w-full rounded-lg border border-white/10 bg-graphite px-3 text-base outline-none focus:border-lime-brand aria-invalid:border-red-400"
      />
      {hint && !error && <span className="mt-1 block text-xs text-white/50">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-300">{error}</span>}
    </label>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx('surface-panel rounded-[var(--radius-card)] border border-line p-5', className)}
    >
      {children}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10 text-white/60">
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
        className="h-1.5 overflow-hidden rounded-full bg-white/10"
      >
        <div className="h-full bg-lime-brand transition-all" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 text-xs text-white/60">{label}</p>
    </div>
  );
}
