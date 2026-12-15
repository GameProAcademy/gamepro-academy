-- Real WordPress data (audit 2026-12-15): Dailymotion ids are 19 chars; 517 lessons use Bunny Stream
-- ("libraryId/guid"). Widen provider list and id format.
alter table public.lesson_translations drop constraint lesson_translations_video_provider_check;
alter table public.lesson_translations drop constraint lesson_translations_video_id_check;
alter table public.lesson_translations
  add constraint lesson_translations_video_provider_check
    check (video_provider in ('dailymotion', 'youtube', 'vimeo', 'bunny')),
  add constraint lesson_translations_video_id_check
    check (video_id ~ '^[A-Za-z0-9_-]{5,32}$' or video_id ~ '^[0-9]{3,10}/[0-9a-f-]{36}$');
