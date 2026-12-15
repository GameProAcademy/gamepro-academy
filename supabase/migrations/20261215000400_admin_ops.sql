-- Lesson complementary text is stored as plain text / light markdown, never HTML (XSS-safe by design).
alter table public.lesson_translations rename column body_html to body_md;

-- Atomic reorder helpers for the API (service_role only). Positions use deferrable unique constraints.
create or replace function public.reorder_modules(p_course_id uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.modules where course_id = p_course_id) <> coalesce(array_length(p_ids, 1), 0)
     or exists (select 1 from unnest(p_ids) i where not exists (
       select 1 from public.modules m where m.id = i and m.course_id = p_course_id)) then
    raise exception 'ids must be exactly the modules of the course' using errcode = '22023';
  end if;
  set constraints all deferred;
  update public.modules m set position = o.ord
    from unnest(p_ids) with ordinality as o(id, ord) where m.id = o.id;
end; $$;

create or replace function public.reorder_lessons(p_module_id uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.lessons where module_id = p_module_id) <> coalesce(array_length(p_ids, 1), 0)
     or exists (select 1 from unnest(p_ids) i where not exists (
       select 1 from public.lessons l where l.id = i and l.module_id = p_module_id)) then
    raise exception 'ids must be exactly the lessons of the module' using errcode = '22023';
  end if;
  set constraints all deferred;
  update public.lessons l set position = o.ord
    from unnest(p_ids) with ordinality as o(id, ord) where l.id = o.id;
end; $$;

revoke execute on function public.reorder_modules(uuid, uuid[]) from public, anon, authenticated;
revoke execute on function public.reorder_lessons(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_modules(uuid, uuid[]) to service_role;
grant execute on function public.reorder_lessons(uuid, uuid[]) to service_role;
