import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '../i18n';
import { LanguageSelector } from './LanguageSelector';

describe('LanguageSelector', () => {
  it('lists five locales with SVG flag images (no emoji) and persists choice', () => {
    render(<LanguageSelector />);
    fireEvent.click(screen.getByRole('button', { name: /:/ }));
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(5);
    for (const opt of options) {
      expect(opt.querySelector('img')).not.toBeNull();
      expect(opt.textContent).not.toMatch(/\p{Regional_Indicator}/u);
    }
    fireEvent.click(screen.getByText('Français'));
    expect(window.localStorage.getItem('gpa.locale')).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
  });
});
