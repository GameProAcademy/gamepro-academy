import { z } from 'zod';
import { LOCALES, TRANSLATION_STATUSES } from './locales';
import { VIDEO_PROVIDERS } from './video';

export const CONTENT_STATUSES = ['draft', 'published', 'archived'] as const;
export const COURSE_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;

const slug = z
  .string()
  .regex(/^[a-z0-9-]{2,96}$/, 'Use letras minúsculas, números e hífens (2–96).');
const localeEnum = z.enum(LOCALES);
const trStatus = z.enum(TRANSLATION_STATUSES);
const shortText = (max: number) => z.string().trim().max(max);

export const courseTranslationInput = z.object({
  status: trStatus.default('draft'),
  title: shortText(200).min(1),
  description: shortText(5000).optional().nullable(),
  objectives: shortText(5000).optional().nullable(),
  prerequisites: shortText(5000).optional().nullable(),
});

export const courseInput = z.object({
  slug,
  level: z.enum(COURSE_LEVELS).nullable().optional(),
  featured: z.boolean().default(false),
  certificate_enabled: z.boolean().default(false),
  status: z.enum(CONTENT_STATUSES).default('draft'),
  translations: z.partialRecord(localeEnum, courseTranslationInput).default({}),
});
export type CourseInput = z.infer<typeof courseInput>;
export const coursePatch = courseInput.partial();

export const moduleTranslationInput = z.object({
  status: trStatus.default('draft'),
  title: shortText(200).min(1),
});

export const moduleInput = z.object({
  status: z.enum(CONTENT_STATUSES).default('draft'),
  translations: z.partialRecord(localeEnum, moduleTranslationInput).default({}),
});
export const modulePatch = moduleInput.partial();

export const lessonTranslationInput = z.object({
  status: trStatus.default('draft'),
  title: shortText(200).min(1),
  description: shortText(5000).optional().nullable(),
  body_md: shortText(50000).optional().nullable(),
  transcript: shortText(200000).optional().nullable(),
  video_provider: z.enum(VIDEO_PROVIDERS).optional().nullable(),
  video_url: z.string().trim().max(2048).optional().nullable(),
});

export const lessonInput = z.object({
  status: z.enum(CONTENT_STATUSES).default('draft'),
  required: z.boolean().default(true),
  duration_seconds: z.number().int().min(0).max(86400).nullable().optional(),
  allow_pdf_download: z.boolean().default(false),
  translations: z.partialRecord(localeEnum, lessonTranslationInput).default({}),
});
export const lessonPatch = lessonInput.partial();

export const reorderInput = z.object({ ids: z.array(z.string().uuid()).min(1).max(500) });

/**
 * Publication rule (mission §11.4): publishing requires the primary language (pt-BR) to exist
 * and be published; other translations publish independently.
 */
export function primaryReadyForPublish(
  translations: Partial<Record<(typeof LOCALES)[number], { status: string; title: string }>>,
): boolean {
  const pt = translations['pt-BR'];
  return Boolean(pt && pt.status === 'published' && pt.title.trim().length > 0);
}
