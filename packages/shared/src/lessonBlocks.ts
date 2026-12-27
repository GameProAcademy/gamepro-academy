import { z } from 'zod';

/**
 * Rich lesson content ("blocks"), stored per lesson + locale in lesson_translations.content.
 * Media never carries a URL: only server-generated keys under `media/` in the private bucket. The API
 * signs them for a student only after the same checks as the lesson itself (access, publication,
 * scheduled release), so a lesson's files are never public.
 */
export const MEDIA_KEY_PATTERN =
  /^media\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(webp|jpg|png|avif|mp3|m4a|mp4|webm|vtt)$/;
export const mediaKey = z.string().regex(MEDIA_KEY_PATTERN, 'Chave de mídia inválida.');

const t = (max: number) => z.string().trim().max(max);
const req = (max: number) => t(max).min(1);
/** Stable id for interactive blocks (local answers are stored under it). */
const blockId = z.string().regex(/^[a-z0-9-]{2,40}$/);
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .refine((u) => {
    try {
      const x = new URL(u);
      return x.protocol === 'https:' && !x.username && !x.password;
    } catch {
      return false;
    }
  }, 'Use um link https.');

const heading = z.object({
  type: z.literal('heading'),
  text: req(200),
  level: z.union([z.literal(2), z.literal(3)]).default(2),
});
/** Light markdown only: paragraphs, **bold**, *italic*, "- " lists, "1. " lists. No HTML. */
const text = z.object({ type: z.literal('text'), md: req(8000) });
const image = z.object({
  type: z.literal('image'),
  src: mediaKey,
  alt: req(300),
  caption: t(300).optional(),
  credit: t(200).optional(),
  wide: z.boolean().optional(),
});
const audio = z.object({
  type: z.literal('audio'),
  src: mediaKey,
  title: req(200),
  duration: z.number().int().min(1).max(14400).optional(),
});
const video = z.object({
  type: z.literal('video'),
  src: mediaKey,
  poster: mediaKey.optional(),
  captions: mediaKey.optional(),
  title: req(200),
  duration: z.number().int().min(1).max(14400).optional(),
});
const callout = z.object({
  type: z.literal('callout'),
  tone: z.enum(['info', 'tip', 'warning', 'pro', 'story']).default('info'),
  title: t(200).optional(),
  md: req(4000),
});
const quote = z.object({ type: z.literal('quote'), text: req(1000), author: t(200).optional() });
const stats = z.object({
  type: z.literal('stats'),
  items: z
    .array(z.object({ value: req(24), label: req(200), source: t(200).optional() }))
    .min(1)
    .max(6),
});
const steps = z.object({
  type: z.literal('steps'),
  items: z
    .array(z.object({ title: req(200), md: t(2000).optional() }))
    .min(1)
    .max(12),
});
const flipcards = z.object({
  type: z.literal('flipcards'),
  items: z
    .array(z.object({ front: req(300), back: req(1000) }))
    .min(1)
    .max(12),
});
const checklist = z.object({
  type: z.literal('checklist'),
  id: blockId,
  title: t(200).optional(),
  items: z.array(req(300)).min(1).max(20),
});
const reflection = z.object({
  type: z.literal('reflection'),
  id: blockId,
  prompt: req(500),
  placeholder: t(300).optional(),
});
const breathing = z.object({
  type: z.literal('breathing'),
  pattern: z.enum(['cyclic-sigh', 'box']),
  rounds: z.number().int().min(1).max(30).default(5),
  title: t(200).optional(),
});
const scale = z.object({
  type: z.literal('scale'),
  id: blockId,
  question: req(300),
  minLabel: req(80),
  maxLabel: req(80),
  /** Feedback by score band, inclusive bounds on a 0–10 scale. */
  bands: z
    .array(
      z.object({
        from: z.number().int().min(0).max(10),
        to: z.number().int().min(0).max(10),
        md: req(1000),
      }),
    )
    .min(1)
    .max(5),
});
const compare = z.object({
  type: z.literal('compare'),
  left: z.object({ title: req(120), items: z.array(req(300)).min(1).max(10) }),
  right: z.object({ title: req(120), items: z.array(req(300)).min(1).max(10) }),
});
const timeline = z.object({
  type: z.literal('timeline'),
  items: z
    .array(z.object({ label: req(40), title: req(200), md: t(1000).optional() }))
    .min(1)
    .max(12),
});
const choice = z.object({
  type: z.literal('choice'),
  id: blockId,
  question: req(500),
  options: z
    .array(z.object({ label: req(300), feedback: req(1000), best: z.boolean().optional() }))
    .min(2)
    .max(5),
});
const sources = z.object({
  type: z.literal('sources'),
  items: z
    .array(z.object({ title: req(300), url: httpsUrl }))
    .min(1)
    .max(20),
});
const divider = z.object({ type: z.literal('divider') });

export const lessonBlock = z.discriminatedUnion('type', [
  heading,
  text,
  image,
  audio,
  video,
  callout,
  quote,
  stats,
  steps,
  flipcards,
  checklist,
  reflection,
  breathing,
  scale,
  compare,
  timeline,
  choice,
  sources,
  divider,
]);
export type LessonBlock = z.infer<typeof lessonBlock>;

export const lessonContent = z
  .object({ v: z.literal(1), blocks: z.array(lessonBlock).max(200) })
  .superRefine((c, ctx) => {
    const ids = new Set<string>();
    for (const b of c.blocks) {
      if ('id' in b) {
        if (ids.has(b.id)) ctx.addIssue({ code: 'custom', message: `id repetido: ${b.id}` });
        ids.add(b.id);
      }
    }
  });
export type LessonContent = z.infer<typeof lessonContent>;

/** Every media key a content document points to (images, audio, video, posters, captions). */
export function mediaKeysOf(content: unknown): string[] {
  const parsed = lessonContent.safeParse(content);
  if (!parsed.success) return [];
  const out = new Set<string>();
  for (const b of parsed.data.blocks) {
    if (b.type === 'image' || b.type === 'audio') out.add(b.src);
    if (b.type === 'video') {
      out.add(b.src);
      if (b.poster) out.add(b.poster);
      if (b.captions) out.add(b.captions);
    }
  }
  return [...out];
}

/** Unlock moment of a module for one student (anchor = enrollment date, or now if not enrolled). */
export function releaseDate(anchor: Date, releaseAfterDays: number): Date {
  return new Date(anchor.getTime() + Math.max(0, releaseAfterDays) * 86_400_000);
}
