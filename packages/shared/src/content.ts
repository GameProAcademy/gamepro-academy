import { z } from 'zod';
import { LOCALES } from './locales';
import { VIDEO_PROVIDERS } from './video';

const localeEnum = z.enum(LOCALES);
const text = (max: number) => z.string().trim().max(max);

/* ------------------------------------------------------------------------------------ quizzes */

const questionTr = z.object({
  prompt: text(2000).min(1),
  explanation: text(2000).optional().nullable(),
});
const optionTr = z.object({ label: text(500).min(1) });

export const quizOption = z
  .object({
    is_correct: z.boolean(),
    translations: z.partialRecord(localeEnum, optionTr),
  })
  .refine((o) => Boolean(o.translations['pt-BR']), {
    message: 'Cada alternativa precisa de texto em português (Brasil).',
  });

export const quizQuestion = z
  .object({
    kind: z.enum(['single', 'multiple']),
    translations: z.partialRecord(localeEnum, questionTr),
    options: z.array(quizOption).min(2, 'Mínimo de 2 alternativas.').max(8),
  })
  .superRefine((q, ctx) => {
    if (!q.translations['pt-BR']) {
      ctx.addIssue({
        code: 'custom',
        message: 'A pergunta precisa de texto em português (Brasil).',
      });
    }
    const right = q.options.filter((o) => o.is_correct).length;
    if (q.kind === 'single' && right !== 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'Escolha única: marque exatamente 1 alternativa correta.',
      });
    }
    if (q.kind === 'multiple' && right < 1) {
      ctx.addIssue({
        code: 'custom',
        message: 'Múltipla escolha: marque ao menos 1 alternativa correta.',
      });
    }
  });

export const quizInput = z.object({
  pass_percent: z.number().int().min(1).max(100).default(70),
  max_attempts: z.number().int().min(1).max(50).nullable().default(null),
  questions: z.array(quizQuestion).max(50),
});
export type QuizInput = z.infer<typeof quizInput>;

/* ------------------------------------------------------------------------------- page builder */

/** Course list blocks reference courses by slug; slugs are re-validated when rendering. */
const slugRef = z.string().regex(/^[a-z0-9-]{2,96}$/);
const mapId = z.enum([
  'de_mirage',
  'de_inferno',
  'de_dust2',
  'de_nuke',
  'de_ancient',
  'de_anubis',
  'de_overpass',
  'de_vertigo',
  'de_train',
  'de_cache',
]);
/** Internal paths ("/courses") or https URLs only: no javascript:, data:, protocol-relative. */
export const safeHref = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^\/(?!\/)[\w\-/?=&.#%]*$/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v), {
    message: 'Use um caminho interno (/…) ou um link https://',
  });

export const pageBlock = z.discriminatedUnion('type', [
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal('hero'),
    eyebrow: text(80).optional(),
    title: text(160).min(1),
    subtitle: text(400).optional(),
    map: mapId.optional(),
    cta_label: text(60).optional(),
    cta_href: safeHref.optional(),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal('text'),
    heading: text(160).optional(),
    body: text(10000).min(1),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal('courses'),
    heading: text(160).optional(),
    mode: z.enum(['featured', 'latest', 'selected']),
    slugs: z.array(slugRef).max(12).default([]),
    limit: z.number().int().min(1).max(12).default(4),
  }),
  /** One learning track (course category) as a scrolling row; heading defaults to its name. */
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal('track'),
    track: z.string().regex(/^[a-z0-9-]{0,64}$/),
    heading: text(160).optional(),
  }),
  /** Every learning track, in the order set in Admin › Trilhas. */
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal('all_tracks'),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal('callout'),
    tone: z.enum(['lime', 'context', 'warning']),
    title: text(160).min(1),
    body: text(1000).optional(),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal('video'),
    provider: z.enum(VIDEO_PROVIDERS),
    url: z.string().trim().max(2048),
    caption: text(200).optional(),
  }),
  z.object({
    id: z.string().min(1).max(40),
    type: z.literal('stats'),
    items: z
      .array(z.object({ value: text(20).min(1), label: text(60).min(1) }))
      .min(1)
      .max(4),
  }),
]);
export type PageBlock = z.infer<typeof pageBlock>;

export const pageDocument = z.object({
  version: z.literal(1),
  blocks: z.array(pageBlock).max(40),
});
export type PageDocument = z.infer<typeof pageDocument>;

/** Reserved page edited in Admin › Páginas that drives the home page below "Continue learning". */
export const HOME_PAGE_SLUG = 'inicio';

export const pageSlug = z
  .string()
  .regex(/^[a-z0-9-]{1,80}$/, 'Use letras minúsculas, números e hífens.');

export const pageSaveInput = z.object({
  locale: localeEnum,
  title: text(200).min(1),
  document: pageDocument,
  publish: z.boolean().default(false),
});
export type PageSaveInput = z.infer<typeof pageSaveInput>;
