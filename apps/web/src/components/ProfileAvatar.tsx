import { useMemo, useState } from 'react';
import { GAMEPRO_ID_ISSUER } from '../lib/gameproId';

/**
 * The user's photo comes from the GamePro ID (the same public URL as the OIDC `picture` claim), so a
 * change made there shows up here without copying anything. The query changes every minute so a new
 * photo appears soon after the user returns; with no photo (404) the initials are shown.
 */
export function gameproAvatarUrl(gameproId: string, now = Date.now()): string {
  return `${GAMEPRO_ID_ISSUER}/avatars/${gameproId}.webp?t=${Math.floor(now / 60_000)}`;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase() || '?';
}

export function ProfileAvatar({
  gameproId,
  name,
  alt,
}: {
  gameproId: string | null | undefined;
  name: string;
  alt: string;
}) {
  const src = useMemo(() => (gameproId ? gameproAvatarUrl(gameproId) : null), [gameproId]);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const url = src && src !== failedSrc ? src : null;
  return (
    <div
      data-profile-avatar
      className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-lime-brand/40 bg-ink shadow-[0_0_0_4px_rgba(0,0,0,0.25)] sm:h-24 sm:w-24"
    >
      {url ? (
        <img
          src={url}
          alt={alt}
          width={96}
          height={96}
          className="h-full w-full object-cover"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(url)}
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center font-display text-2xl font-bold text-lime-brand"
        >
          {initialsOf(name)}
        </span>
      )}
    </div>
  );
}
