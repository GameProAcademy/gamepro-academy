-- WordPress/Tutor course import (2026-12-15). Applied to the live project in four steps:
--   wp_import_staging        → private staging table + single-use token + public.stage_wp_import()
--   (browser in the owner's wp-admin posted the read-only extraction once: staging id 1)
--   wp_import_staging_close  → stage_wp_import() dropped and tokens deleted right after
--   wp_import_function       → private.slugify(), private.run_wp_import(staging_id) (below, final form)
-- Then: select private.run_wp_import(1) → 25 courses, 68 modules, 495 lessons, 971 lesson translations.
-- Cross-check against the owner's .wpress backup (database.sql, never committed): same 495 lessons and
-- identical pt-BR video fingerprint (md5 c2eaa70c3d813f1390bb87cb96552161).
create table if not exists private.wp_import_staging (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  payload jsonb not null
);
create table if not exists private.wp_import_tokens (
  token_hash text primary key,
  expires_at timestamptz not null,
  used_at timestamptz
);
drop function if exists public.stage_wp_import(text, jsonb);

create or replace function private.slugify(p text)
returns text language sql immutable set search_path = '' as $$
  select left(trim(both '-' from regexp_replace(
    lower(translate(p, 'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')),
    '[^a-z0-9]+', '-', 'g')), 90);
$$;
-- private.run_wp_import(bigint): see the live definition (pg_get_functiondef). Rules:
--  * course per BR group (other languages aligned by WordPress creation order, verified by topic counts);
--  * module/lesson order = Tutor menu_order; translations of modules/lessons only when the language course
--    has exactly the BR structure (13 language versions differ → listed in docs/migration/IMPORT_REPORT.md);
--  * lesson published only with a playable pt-BR video (Dailymotion/Bunny) or text; other languages stored
--    only with their own video, otherwise the player falls back to pt-BR;
--  * course/module published when they contain ≥1 published lesson; certificates on; In-Game featured.
