-- Per-language course covers. A translation may carry its own cover (e.g. the title drawn in that
-- language); when null, the course-level cover (courses.cover_path) is used. Same key format as the
-- course cover: an immutable R2 key under cover/, served by GET /v1/public/covers/*.
alter table public.course_translations
  add column if not exists cover_path text
  check (
    cover_path is null
    or cover_path ~ '^cover/[0-9]{4}/[0-9]{2}/[0-9a-f-]{36}\.(webp|png|jpg|avif)$'
  );

comment on column public.course_translations.cover_path is
  'Optional cover for this language (R2 key under cover/); falls back to courses.cover_path.';
