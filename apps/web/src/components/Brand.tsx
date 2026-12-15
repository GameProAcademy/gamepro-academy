import { Link } from 'react-router-dom';
import gameproSymbol from '../assets/auth/gamepro-symbol.png';
import { cx } from './ui';

/** GamePro symbol + "GAMEPRO" / "ACADEMY" (same lockup as the CS2 PRO Brand, Academy descriptor). */
export function AcademyBrand({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cx('group flex shrink-0 items-center gap-3', className)}
      aria-label="GamePro Academy"
      data-academy-brand
    >
      <span className="relative flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-slate-panel shadow-[var(--shadow-card)] transition-colors group-hover:border-lime-brand/40">
        <img
          src={gameproSymbol}
          alt="GamePro"
          width={28}
          height={28}
          className="size-7 object-contain"
        />
      </span>
      <span className="whitespace-nowrap leading-none">
        <span className="block font-display text-base font-bold uppercase tracking-[0.14em] text-white">
          GamePro
        </span>
        <span className="-mt-px block font-mono text-xs uppercase leading-none tracking-[0.24em] text-lime-brand">
          Academy
        </span>
      </span>
    </Link>
  );
}
