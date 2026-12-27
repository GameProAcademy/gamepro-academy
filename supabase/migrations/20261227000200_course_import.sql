-- Operator course import (batch production of complete courses).
-- Called only by the API (service_role) after the one-time ingest token and a strict zod schema
-- (including every lesson's rich content) have been checked. Insert-only: an existing slug is refused,
-- nothing is overwritten. Quizzes go through the existing admin_save_quiz.

create or replace function public.import_course_doc(p_doc jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c jsonb := p_doc -> 'course';
  v_course uuid;
  v_module uuid;
  v_lesson uuid;
  m jsonb; l jsonb; t jsonb; cat text;
  mi integer := 0; li integer;
begin
  if c is null or nullif(btrim(c ->> 'slug'), '') is null then
    raise exception 'invalid course doc' using errcode = '22023';
  end if;
  if exists (select 1 from public.courses where slug = c ->> 'slug') then
    raise exception 'course slug already exists' using errcode = '23505';
  end if;

  insert into public.courses (slug, status, level, cover_path, certificate_enabled, featured, position)
  values (c ->> 'slug', 'published', c ->> 'level', nullif(c ->> 'cover_path', ''),
          coalesce((c ->> 'certificate_enabled')::boolean, true),
          coalesce((c ->> 'featured')::boolean, false),
          coalesce((c ->> 'position')::int, 0))
  returning id into v_course;

  for t in select * from jsonb_array_elements(c -> 'translations') loop
    insert into public.course_translations (course_id, locale, status, title, description)
    values (v_course, t ->> 'locale', 'published', t ->> 'title', t ->> 'description');
  end loop;

  for cat in select jsonb_array_elements_text(coalesce(c -> 'category_ids', '[]'::jsonb)) loop
    insert into public.course_categories (course_id, category_id) values (v_course, cat::uuid);
  end loop;

  for m in select * from jsonb_array_elements(p_doc -> 'modules') loop
    mi := mi + 1;
    insert into public.modules (course_id, position, status, release_after_days)
    values (v_course, mi, 'published', coalesce((m ->> 'release_after_days')::int, 0))
    returning id into v_module;
    for t in select * from jsonb_array_elements(m -> 'translations') loop
      insert into public.module_translations (module_id, locale, status, title)
      values (v_module, t ->> 'locale', 'published', t ->> 'title');
    end loop;
    li := 0;
    for l in select * from jsonb_array_elements(m -> 'lessons') loop
      li := li + 1;
      insert into public.lessons (module_id, position, status, required, duration_seconds)
      values (v_module, li, 'published', true, coalesce((l ->> 'duration_seconds')::int, 0))
      returning id into v_lesson;
      for t in select * from jsonb_array_elements(l -> 'translations') loop
        insert into public.lesson_translations (lesson_id, locale, status, title, description, transcript, content)
        values (v_lesson, t ->> 'locale', 'published', t ->> 'title', t ->> 'description',
                t ->> 'transcript', t -> 'content');
      end loop;
      if l ? 'quiz' and jsonb_typeof(l -> 'quiz') = 'object' then
        perform public.admin_save_quiz(v_lesson, l -> 'quiz');
      end if;
    end loop;
  end loop;

  return v_course;
end;
$$;

revoke all on function public.import_course_doc(jsonb) from public, anon, authenticated;
grant execute on function public.import_course_doc(jsonb) to service_role;
