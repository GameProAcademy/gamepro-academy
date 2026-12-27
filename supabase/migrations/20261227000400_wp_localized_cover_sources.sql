-- Per-language cover sources of the courses migrated from WordPress. There each language was a separate
-- course; these are the languages whose featured image (_thumbnail_id -> _wp_attached_file in the
-- backup) differs from the [BR] one. The other courses use the same art in every language.
-- Copied to R2 by POST /v1/admin/import/wp-covers.
alter table public.course_translations add column if not exists source_cover_url text
  check (source_cover_url is null or source_cover_url ~ '^https://hub\.gamepro\.academy/wp-content/uploads/[A-Za-z0-9/_.-]+$');
comment on column public.course_translations.source_cover_url is
  'Original WordPress cover for this language; copied to R2 by POST /v1/admin/import/wp-covers.';

update public.course_translations t set source_cover_url = v.url
from (values
  ('alongamentos-respiracao-e-mobilidade', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-5-en.jpg'),
  ('alongamentos-respiracao-e-mobilidade', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-5-es.jpg'),
  ('alongamentos-respiracao-e-mobilidade', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-5-fr.jpg'),
  ('desenvolvimento-pessoal', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-6-en.jpg'),
  ('desenvolvimento-pessoal', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-6-es.jpg'),
  ('desenvolvimento-pessoal', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-6-fr.jpg'),
  ('drives-mentais', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-7-en.jpg'),
  ('drives-mentais', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-7-es.jpg'),
  ('drives-mentais', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-7-fr.jpg'),
  ('fundamentos-do-sucesso', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-9-en.jpg'),
  ('fundamentos-do-sucesso', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-9-es.jpg'),
  ('fundamentos-do-sucesso', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-9-fr.jpg'),
  ('mindset-de-campeao', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-10-en.jpg'),
  ('mindset-de-campeao', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-10-es.jpg'),
  ('mindset-de-campeao', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-10-fr.jpg'),
  ('oratoria-e-comunicacao', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-11-en.jpg'),
  ('oratoria-e-comunicacao', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-11-es.jpg'),
  ('oratoria-e-comunicacao', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-11-fr.jpg'),
  ('rotina-produtiva', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-12-en.jpg'),
  ('rotina-produtiva', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-12-es.jpg'),
  ('rotina-produtiva', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-12-fr.jpg'),
  ('edicao-de-video', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-15-en.jpg'),
  ('edicao-de-video', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-15-es.jpg'),
  ('edicao-de-video', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-15-fr.jpg'),
  ('conteudo-bonus', 'en', 'https://hub.gamepro.academy/wp-content/uploads/2026/04/capa-curso-23.jpg'),
  ('conteudo-bonus', 'es', 'https://hub.gamepro.academy/wp-content/uploads/2026/04/capa-curso-23.jpg'),
  ('conteudo-bonus', 'fr', 'https://hub.gamepro.academy/wp-content/uploads/2026/04/capa-curso-23.jpg'),
  ('conteudo-bonus', 'pt-PT', 'https://hub.gamepro.academy/wp-content/uploads/2026/04/capa-curso-23.jpg')
) as v(slug, locale, url)
join public.courses c on c.slug = v.slug
where t.course_id = c.id and t.locale::text = v.locale and t.source_cover_url is null;
