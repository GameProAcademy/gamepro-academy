import { z } from 'zod';

/** Public player id configured in GamePro's Dailymotion account (not a secret). */
export const DAILYMOTION_PLAYER_ID = 'xppp6';

export const VIDEO_PROVIDERS = ['dailymotion', 'youtube', 'vimeo', 'bunny'] as const;
export type VideoProvider = (typeof VIDEO_PROVIDERS)[number];

export interface ParsedVideo {
  provider: VideoProvider;
  videoId: string;
}

// Legacy ids are ~7 chars (x8abc12); current private ids are 19 chars (k276ctrd41mvNRDceuE).
const DM_ID = /^[a-zA-Z0-9]{5,32}$/;
const YT_ID = /^[a-zA-Z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;

function safeUrl(input: string): URL | null {
  try {
    const url = new URL(input.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, '');
}

export function parseDailymotion(input: string): ParsedVideo | null {
  const url = safeUrl(input);
  if (!url) return null;
  const host = hostOf(url);
  let id: string | undefined;
  if (host === 'dailymotion.com') {
    const m = /^\/(?:embed\/)?video\/([^/_?]+)/.exec(url.pathname);
    id = m?.[1];
  } else if (host === 'dai.ly') {
    id = url.pathname.slice(1).split('/')[0];
  } else if (host === 'geo.dailymotion.com') {
    // https://geo.dailymotion.com/player.html?video=ID or /player/<playerId>.html?video=ID
    id = url.searchParams.get('video') ?? undefined;
  }
  return id && DM_ID.test(id) ? { provider: 'dailymotion', videoId: id } : null;
}

export function parseYouTube(input: string): ParsedVideo | null {
  const url = safeUrl(input);
  if (!url) return null;
  const host = hostOf(url);
  let id: string | undefined;
  if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v') ?? undefined;
    else id = /^\/(?:embed|shorts|live)\/([^/?]+)/.exec(url.pathname)?.[1];
  }
  return id && YT_ID.test(id) ? { provider: 'youtube', videoId: id } : null;
}

export function parseVimeo(input: string): ParsedVideo | null {
  const url = safeUrl(input);
  if (!url) return null;
  const host = hostOf(url);
  let id: string | undefined;
  if (host === 'vimeo.com') id = /^\/(\d+)/.exec(url.pathname)?.[1];
  else if (host === 'player.vimeo.com') id = /^\/video\/(\d+)/.exec(url.pathname)?.[1];
  return id && VIMEO_ID.test(id) ? { provider: 'vimeo', videoId: id } : null;
}

const BUNNY_LIB = /^\d{3,10}$/;
const BUNNY_GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Bunny Stream: https://player.mediadelivery.net/embed/<libraryId>/<videoGuid> → "libraryId/guid". */
export function parseBunny(input: string): ParsedVideo | null {
  const url = safeUrl(input);
  if (!url) return null;
  const host = hostOf(url);
  if (host !== 'player.mediadelivery.net' && host !== 'iframe.mediadelivery.net') return null;
  const m = /^\/(?:embed|play)\/([^/]+)\/([^/?]+)/.exec(url.pathname);
  const lib = m?.[1];
  const guid = m?.[2];
  if (!lib || !guid || !BUNNY_LIB.test(lib) || !BUNNY_GUID.test(guid)) return null;
  return { provider: 'bunny', videoId: `${lib}/${guid.toLowerCase()}` };
}

const PARSERS: Record<VideoProvider, (input: string) => ParsedVideo | null> = {
  dailymotion: parseDailymotion,
  youtube: parseYouTube,
  vimeo: parseVimeo,
  bunny: parseBunny,
};

/** Parses a video page URL for the provider the admin selected. Never accepts embed HTML. */
export function parseVideoUrl(provider: VideoProvider, input: string): ParsedVideo | null {
  if (input.includes('<')) return null;
  return PARSERS[provider](input);
}

/** Official embed URL built only from a validated id. */
export function embedUrl(video: ParsedVideo, opts: { lang?: string } = {}): string {
  switch (video.provider) {
    case 'dailymotion': {
      // GamePro's own Dailymotion player (same one hub.gamepro.academy embeds). Private videos
      // (k… ids) are refused (403) by the generic player, so the owner's player id is required.
      const u = new URL(`https://geo.dailymotion.com/player/${DAILYMOTION_PLAYER_ID}.html`);
      u.searchParams.set('video', video.videoId);
      return u.toString();
    }
    case 'youtube': {
      const u = new URL(`https://www.youtube-nocookie.com/embed/${video.videoId}`);
      u.searchParams.set('rel', '0');
      u.searchParams.set('modestbranding', '1');
      if (opts.lang) u.searchParams.set('hl', opts.lang);
      return u.toString();
    }
    case 'vimeo':
      return `https://player.vimeo.com/video/${video.videoId}?dnt=1`;
    case 'bunny':
      return `https://player.mediadelivery.net/embed/${video.videoId}?autoplay=false&preload=true&responsive=true`;
  }
}

export const videoInputSchema = z.object({
  provider: z.enum(VIDEO_PROVIDERS).default('dailymotion'),
  url: z.string().url().max(2048),
});
