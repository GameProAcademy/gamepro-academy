/**
 * GamePro Academy brand for transactional emails — the ONLY visual difference from the CS2 PRO
 * templates (GameProAcademy/cs2-pro-hub@24fdf40 src/lib/email). Change the logo here, nowhere else.
 * The image is the official GamePro logo (white wordmark, for the dark email shell), self-hosted by
 * the Academy frontend. When the production domain changes, update ACADEMY_ORIGIN.
 */
export const ACADEMY_ORIGIN = 'https://gamepro-academy.pages.dev';

export const EMAIL_BRAND = {
  logoUrl: `${ACADEMY_ORIGIN}/email/gamepro-logo.png`,
  logoWidth: 164,
  logoHeight: 35,
  logoAlt: 'GamePro Academy',
  productLabel: 'ACADEMY',
} as const;
