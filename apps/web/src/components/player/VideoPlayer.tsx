import { embedUrl, type VideoProvider } from '@gamepro/shared';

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
  const src = embedUrl({ provider, videoId }, { lang });
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-2xl shadow-lime-brand/5">
      <iframe
        key={src}
        src={src}
        title={title}
        className="absolute inset-0 h-full w-full"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
      />
    </div>
  );
}
