-- Cover sources of the 25 courses migrated from WordPress (paths from _thumbnail_id → _wp_attached_file, cross-checked with the backup).
alter table public.courses add column if not exists source_cover_url text
  check (source_cover_url is null or source_cover_url ~ '^https://hub\.gamepro\.academy/wp-content/uploads/[A-Za-z0-9/_.-]+$');
comment on column public.courses.source_cover_url is 'Original WordPress cover (migration 2026-12-15); copied to R2 by POST /v1/admin/import/wp-covers.';
update public.courses c set source_cover_url = v.url
from (values
  ('13777', 'https://hub.gamepro.academy/wp-content/uploads/2026/01/curso-30.jpg'),
  ('17656', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-1.jpg'),
  ('17664', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-2.jpg'),
  ('17677', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-3.jpg'),
  ('17694', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-4.jpg'),
  ('17711', 'https://hub.gamepro.academy/wp-content/uploads/2026/04/capa-curso-4-b.jpg'),
  ('17728', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-5-pt.jpg'),
  ('17749', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-6-pt.jpg'),
  ('17775', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-7-pt.jpg'),
  ('17785', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-9-pt.jpg'),
  ('17801', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-8.jpg'),
  ('17805', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-10-pt.jpg'),
  ('17819', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-11-pt.jpg'),
  ('17832', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-12-pt.jpg'),
  ('17871', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-13.jpg'),
  ('17888', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-14.jpg'),
  ('17920', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-15-pt.jpg'),
  ('17978', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-16.jpg'),
  ('18016', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-17.jpg'),
  ('18031', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-18.jpg'),
  ('18053', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-19.jpg'),
  ('18076', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-20.jpg'),
  ('18129', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-21.jpg'),
  ('18168', 'https://hub.gamepro.academy/wp-content/uploads/2026/03/capa-curso-22.jpg'),
  ('19282', 'https://hub.gamepro.academy/wp-content/uploads/2026/04/capa-curso-bonus-v2.jpg')
) as v(source_id, url)
where c.source_system = 'wp-tutor' and c.source_id = v.source_id;
