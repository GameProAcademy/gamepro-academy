import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ProfileAvatar, gameproAvatarUrl, initialsOf } from './ProfileAvatar';

describe('ProfileAvatar', () => {
  it('uses the GamePro ID public photo URL (same as the picture claim), case kept', () => {
    expect(gameproAvatarUrl('hyMYI9', 120_000)).toBe(
      'https://id.gamepro.gg/avatars/hyMYI9.webp?t=2',
    );
  });

  it('shows the photo, and falls back to initials when the ID has none (404)', () => {
    render(<ProfileAvatar gameproId="hyMYI9" name="Ana Souza" alt="Foto de perfil" />);
    const img = screen.getByAltText('Foto de perfil');
    expect(img.getAttribute('src')).toMatch(
      /^https:\/\/id\.gamepro\.gg\/avatars\/hyMYI9\.webp\?t=\d+$/,
    );
    fireEvent.error(img);
    expect(screen.queryByAltText('Foto de perfil')).toBeNull();
    expect(screen.getByText('AS')).toBeTruthy();
  });

  it('shows initials while the GamePro ID is unknown', () => {
    render(<ProfileAvatar gameproId={null} name="GamePro" alt="x" />);
    expect(screen.getByText('G')).toBeTruthy();
    expect(initialsOf('')).toBe('?');
  });
});
