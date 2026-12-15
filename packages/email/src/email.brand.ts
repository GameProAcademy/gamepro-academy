/**
 * GamePro Academy brand for transactional emails — the ONLY visual difference from the CS2 PRO
 * templates (GameProAcademy/cs2-pro-hub@24fdf40 src/lib/email). Change the logo here, nowhere else.
 * The image is a 3x render of the app's own lockup (apps/web/src/components/Brand.tsx — GamePro logo image +
 * "ACADEMY" in lime beside it), produced by scripts/render-logo.mjs, so the e-mail logo is pixel-identical to the
 * one in the app header and auth screens. When the production domain changes, update ACADEMY_ORIGIN.
 */
export const ACADEMY_ORIGIN = 'https://gamepro-academy.pages.dev';

export const EMAIL_BRAND = {
  logoUrl: `${ACADEMY_ORIGIN}/email/gamepro-academy-logo-v2.png`,
  logoWidth: 228,
  logoHeight: 40,
  logoAlt: 'GamePro Academy',
} as const;
