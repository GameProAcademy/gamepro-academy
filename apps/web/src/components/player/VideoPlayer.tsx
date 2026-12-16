import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { embedUrl, type VideoProvider } from '@gamepro/shared';

/**
 * Provider player in a 16:9 frame. Play/pause, volume, fullscreen, speed and captions are the
 * provider's own controls (Dailymotion/YouTube/Vimeo/Bunny); nothing here fakes a control.
 * A loading layer is shown until the embed reports `load`.
 */
export function VideoPlayer({
  provider,
  videoId,
  title,
  lang,
}: {
  provider: VideoProvider;
  videoId: string;
  title: string;
  lang: string;
}) {
  const { t } = useTranslation();
  const src = embedUrl({ provider, videoId }, { lang });
  const [loaded, setLoaded] = useState<string | null>(null);
  return (
    <div
      data-video-player={provider}
      className="relative aspect-video w-full overflow-hidden rounded-xl border border-line/60 bg-black shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)]"
    >
      {loaded !== src ? (
        <div
          role="status"
          className="absolute inset-0 flex items-center justify-center gap-3 bg-ink font-mono text-xs uppercase tracking-[0.18em] text-muted-fg"
        >
          <span className="h-6 w-6 animate-spin rounded-full border-2 border-lime-brand border-t-transparent" />
          {t('lms.player_loading')}
        </div>
      ) : null}
      <iframe
        key={src}
        src={src}
        title={title}
        onLoad={() => setLoaded(src)}
        className="absolute inset-0 h-full w-full"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      />
    </div>
  );
}
