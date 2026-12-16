import { z } from 'zod';
import { LOCALES } from './locales';

/** Admin › Alunos — inputs validated by the API (and reused by the web forms). */

export const STUDENT_SORTS = [
  'created_desc',
  'created_asc',
  'login_desc',
  'name_asc',
  'progress_desc',
] as const;

export const studentListQuery = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  sort: z.enum(STUDENT_SORTS).default('created_desc'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  per_page: z.coerce.number().int().min(10).max(200).default(50),
});
export type StudentListQuery = z.infer<typeof studentListQuery>;

const displayName = z.string().trim().min(1, 'Informe o nome.').max(80);

export const studentCreateInput = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido.').max(254),
  display_name: displayName,
  locale: z.enum(LOCALES).default('pt-BR'),
  /** Sends the existing "set/reset password" e-mail so the student chooses a password. */
  send_access_email: z.boolean().default(true),
  course_ids: z.array(z.string().uuid()).max(100).default([]),
  /** Internal note (admin only), e.g. where the account was imported from. */
  note: z.string().trim().max(5000).optional(),
});
export type StudentCreateInput = z.infer<typeof studentCreateInput>;

export const studentPatch = z
  .object({
    display_name: displayName.optional(),
    locale: z.enum(LOCALES).optional(),
    note: z.string().trim().max(5000).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nada para alterar.' });
export type StudentPatch = z.infer<typeof studentPatch>;

export const studentStatusInput = z.object({
  status: z.enum(['active', 'inactive']),
  reason: z.string().trim().max(500).optional(),
});

export const signupEventInput = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});
