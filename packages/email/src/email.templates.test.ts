import { describe, expect, it } from 'vitest';
import { EMAIL_BRAND } from './email.brand';
import { EMAIL_LOCALES } from './email.locale';
import { AUTH_TEMPLATE_IDS, renderAuthEmail, renderAuthEmailMultilang } from './email.templates';

describe('Academy auth emails (CS2 PRO templates, Academy logo)', () => {
  it.each(AUTH_TEMPLATE_IDS)(
    '%s: every locale renders with the Academy logo and no CS2 PRO branding',
    (id) => {
      for (const locale of EMAIL_LOCALES) {
        const r = renderAuthEmail(id, locale);
        expect(r.html).toContain(EMAIL_BRAND.logoUrl);
        expect(r.html).toContain(`alt="${EMAIL_BRAND.logoAlt}"`);
        expect(r.html).toContain(`lang="${locale}"`);
        for (const banned of [
          'CS2 PRO',
          'INSIGHTS',
          'gamepro.network',
          'partidas',
          'matches',
          'Steam',
        ]) {
          expect(r.html, `${id}.${locale} contains ${banned}`).not.toContain(banned);
          expect(r.text).not.toContain(banned);
        }
        expect(r.subject.length).toBeGreaterThan(3);
        expect(r.text.length).toBeGreaterThan(20); // plain-text alternative
        const placeholder = id === 'reauthentication' ? '{{ .Token }}' : '{{ .ConfirmationURL }}';
        expect(r.html).toContain(placeholder);
      }
    },
  );

  it.each(AUTH_TEMPLATE_IDS)('%s: multilang switches on .Data.locale with pt-BR default', (id) => {
    const m = renderAuthEmailMultilang(id);
    for (const l of ['en', 'es', 'fr', 'pt-PT']) expect(m.html).toContain(`eq .Data.locale "${l}"`);
    expect(m.html).toContain('{{ else }}');
    expect(m.html.trim().endsWith('{{ end }}')).toBe(true);
    expect(m.subject).toContain('{{ else }}');
  });

  it('logo is served over https from the Academy origin', () => {
    expect(EMAIL_BRAND.logoUrl).toMatch(/^https:\/\/gamepro-academy\.pages\.dev\/email\//);
  });
});
