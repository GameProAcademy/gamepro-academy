import { Link } from 'react-router-dom';
import { cx } from './ui';

/**
 * The single official lockup (owner decision 2026-12-15): the GamePro logo image
 * (public/gamepro-logo.png, 659×142) with "ACADEMY" beside it in lime green.
 * Used in the site header, the auth screens and — rendered to PNG by
 * packages/email/scripts/render-logo.mjs — in every transactional e-mail.
 */
export function AcademyBrand({ className }: { className?: string }) {
  return (
    <Link
      to="/"
      className={cx('flex shrink-0 items-center gap-2', className)}
      aria-label="GamePro Academy"
      data-academy-brand
    >
      <img src="/gamepro-logo.png" alt="" width={132} height={28} className="h-6 w-auto sm:h-7" />
      <span className="text-xs font-semibold tracking-[0.25em] text-lime-brand">ACADEMY</span>
    </Link>
  );
}
