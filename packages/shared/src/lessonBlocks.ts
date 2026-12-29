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

/* ------------------------------------------------------------------------------ training tools */

/** Table that becomes cards on phones (first column = the row's name). */
const table = z
  .object({
    type: z.literal('table'),
    title: t(200).optional(),
    head: z.array(req(80)).min(2).max(6),
    rows: z
      .array(z.array(t(300)).min(2).max(6))
      .min(1)
      .max(16),
  })
  .refine((b) => b.rows.every((r) => r.length === b.head.length), 'Linhas com colunas a mais.');
/** Animated chart. `illustrative` marks a didactic curve that is not measured data. */
const chart = z
  .object({
    type: z.literal('chart'),
    kind: z.enum(['bar', 'line']),
    title: req(200),
    unit: t(20).optional(),
    labels: z.array(req(40)).min(2).max(12),
    series: z
      .array(z.object({ name: req(80), values: z.array(z.number().min(0)).min(2).max(12) }))
      .min(1)
      .max(3),
    note: t(400).optional(),
    source: t(200).optional(),
    illustrative: z.boolean().optional(),
  })
  .refine((b) => b.series.every((s) => s.values.length === b.labels.length), 'Série incompleta.');
/** Guided session timer: phases run one after the other, with a soft beep between them. */
const timer = z.object({
  type: z.literal('timer'),
  id: blockId,
  title: req(200),
  phases: z
    .array(
      z.object({
        label: req(80),
        seconds: z.number().int().min(10).max(7200),
        kind: z.enum(['warmup', 'focus', 'play', 'review', 'rest']),
        hint: t(300).optional(),
      }),
    )
    .min(1)
    .max(12),
});
/** Weekly planner: 7 days × time slots, painted with the chosen activity. */
const planner = z.object({
  type: z.literal('planner'),
  id: blockId,
  title: req(200),
  slotMinutes: z.number().int().min(15).max(120).default(30),
  slots: z.array(req(20)).min(3).max(16),
  activities: z
    .array(
      z.object({
        label: req(40),
        color: z.enum(['lime', 'teal', 'amber', 'violet', 'red', 'grey']),
      }),
    )
    .min(2)
    .max(6),
  /** Ready-made weeks: one string per slot, one digit per day (0 = empty, n = activity n). */
  presets: z
    .array(z.object({ label: req(60), rows: z.array(z.string().regex(/^[0-6]{7}$/)).max(16) }))
    .max(5)
    .optional(),
});
/** Tactical board: neutral arena, draggable tokens, arrows and notes. */
const board = z.object({
  type: z.literal('board'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
  layout: z.enum(['arena', 'lanes', 'field']).default('arena'),
});
/** Match journal: one line per match, error categories and an automatic Pareto chart. */
const matchlog = z.object({
  type: z.literal('matchlog'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
  categories: z.array(req(60)).min(3).max(8),
});
/** Image with numbered points (percent coordinates). */
const hotspots = z.object({
  type: z.literal('hotspots'),
  src: mediaKey,
  alt: req(300),
  caption: t(300).optional(),
  points: z
    .array(
      z.object({
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        title: req(120),
        md: req(800),
      }),
    )
    .min(1)
    .max(10),
});
/** Put the steps in the right order (authored in the correct order, shuffled on screen). */
const order = z.object({
  type: z.literal('order'),
  id: blockId,
  question: req(300),
  items: z.array(req(200)).min(3).max(7),
  feedback: req(1000),
});

/* ----------------------------------------------------------------------------- community tools */

/** Fill-in message: the student types the fields once and copies any of the ready templates. */
const message = z
  .object({
    type: z.literal('message'),
    id: blockId,
    title: req(200),
    hint: t(400).optional(),
    fields: z
      .array(
        z.object({
          key: z.string().regex(/^[a-z]{2,20}$/),
          label: req(80),
          placeholder: t(160).optional(),
          long: z.boolean().optional(),
        }),
      )
      .min(1)
      .max(10),
    templates: z
      .array(z.object({ label: req(60), subject: t(200).optional(), body: req(3000) }))
      .min(1)
      .max(8),
  })
  .refine((b) => {
    const keys = new Set(b.fields.map((f) => f.key));
    return b.templates.every((x) =>
      [...`${x.subject ?? ''} ${x.body}`.matchAll(/\{(\w+)\}/g)].every((m) => keys.has(m[1] ?? '')),
    );
  }, 'Modelo usa um campo que não existe.');
/** Conversation simulator: each answer moves a meter, and the total picks the ending. */
const dialogue = z.object({
  type: z.literal('dialogue'),
  id: blockId,
  title: req(200),
  intro: t(600).optional(),
  meter: req(60),
  steps: z
    .array(
      z.object({
        who: req(40),
        text: req(500),
        options: z
          .array(
            z.object({
              label: req(300),
              reply: req(300),
              feedback: req(600),
              effect: z.number().int().min(-3).max(3),
            }),
          )
          .min(2)
          .max(4),
      }),
    )
    .min(2)
    .max(8),
  /** The last ending whose `min` is reached is shown; the first one is the floor. */
  endings: z
    .array(z.object({ min: z.number().int().min(-24).max(24), title: req(120), md: req(800) }))
    .min(1)
    .max(5),
});
/** Cards sorted into two or three groups, one at a time, with an explanation for each. */
const sorter = z
  .object({
    type: z.literal('sorter'),
    id: blockId,
    question: req(300),
    buckets: z.array(req(40)).min(2).max(3),
    cards: z
      .array(z.object({ text: req(300), bucket: z.number().int().min(0).max(2), why: req(400) }))
      .min(3)
      .max(12),
  })
  .refine((b) => b.cards.every((c) => c.bucket < b.buckets.length), 'Grupo inexistente.');
/** Self-assessment radar: measurements are kept, so a later lesson shows before and after. */
const radar = z.object({
  type: z.literal('radar'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
  axes: z
    .array(z.object({ label: req(40), question: req(200), tip: req(400) }))
    .min(3)
    .max(8),
});
/** Private map of people the student knows (kept on the device only). */
const contacts = z.object({
  type: z.literal('contacts'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
  stages: z.array(req(40)).min(2).max(4),
});
/** One-page player card drawn on the device and saved as an image. */
const playercard = z.object({
  type: z.literal('playercard'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
});

/* ------------------------------------------------------------------------------- results tools */

/** One-page media kit drawn on the device and saved as an image. */
const mediakit = z.object({
  type: z.literal('mediakit'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
});
/** Price range for a sponsored job, from the student's own numbers. */
const pricing = z.object({
  type: z.literal('pricing'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
});
/** Income split into pots (suggested percentages add up to 100) and months of reserve. */
const budget = z
  .object({
    type: z.literal('budget'),
    id: blockId,
    title: req(200),
    hint: t(400).optional(),
    pots: z
      .array(z.object({ label: req(40), percent: z.number().int().min(0).max(100), tip: req(300) }))
      .min(2)
      .max(5),
  })
  .refine((b) => b.pots.reduce((n, p) => n + p.percent, 0) === 100, 'Os potes devem somar 100%.');
/** Practice contract: the student marks each clause, then sees the review. */
const contract = z.object({
  type: z.literal('contract'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
  doc: req(120),
  clauses: z
    .array(
      z.object({
        title: req(80),
        text: req(600),
        /** 0 = clear, 1 = ask first, 2 = do not sign like this. */
        risk: z.number().int().min(0).max(2),
        why: req(400),
        fix: req(400),
      }),
    )
    .min(3)
    .max(12),
});
/** Monthly numbers of a career, one row per month, with the trend of each metric. */
const scoreboard = z.object({
  type: z.literal('scoreboard'),
  id: blockId,
  title: req(200),
  hint: t(400).optional(),
  metrics: z
    .array(z.object({ label: req(40), hint: req(120) }))
    .min(2)
    .max(6),
});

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
  table,
  chart,
  timer,
  planner,
  board,
  matchlog,
  hotspots,
  order,
  message,
  dialogue,
  sorter,
  radar,
  contacts,
  playercard,
  mediakit,
  pricing,
  budget,
  contract,
  scoreboard,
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
    if (b.type === 'image' || b.type === 'audio' || b.type === 'hotspots') out.add(b.src);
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
