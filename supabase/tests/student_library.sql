-- my_library (resume rule, counts, isolation) + course_quiz_lessons (enrollment-gated, ids only). Rollback.
begin;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
 ('99999999-9999-9999-9999-9999999999b1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','lib1@test.local', now()),
 ('99999999-9999-9999-9999-9999999999b2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','lib2@test.local', now());
insert into public.courses (id, slug, status) values ('c0000000-0000-0000-0000-0000000000b1','lib-curso','published');
insert into public.course_translations (course_id, locale, status, title) values ('c0000000-0000-0000-0000-0000000000b1','pt-BR','published','Curso Lib');
insert into public.modules (id, course_id, position, status) values
 ('d0000000-0000-0000-0000-0000000000b1','c0000000-0000-0000-0000-0000000000b1',1,'published'),
 ('d0000000-0000-0000-0000-0000000000b2','c0000000-0000-0000-0000-0000000000b1',2,'published');
insert into public.lessons (id, module_id, position, status, required) values
 ('e0000000-0000-0000-0000-0000000000b1','d0000000-0000-0000-0000-0000000000b1',1,'published', true),
 ('e0000000-0000-0000-0000-0000000000b2','d0000000-0000-0000-0000-0000000000b1',2,'published', true),
 ('e0000000-0000-0000-0000-0000000000b3','d0000000-0000-0000-0000-0000000000b2',1,'published', false),
 ('e0000000-0000-0000-0000-0000000000b4','d0000000-0000-0000-0000-0000000000b2',2,'draft', true);
insert into public.quizzes (lesson_id) values ('e0000000-0000-0000-0000-0000000000b2');
insert into public.enrollments (user_id, course_id) values ('99999999-9999-9999-9999-9999999999b1','c0000000-0000-0000-0000-0000000000b1');
create temp table results (test text, pass boolean) on commit drop;
grant all on results to anon, authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"99999999-9999-9999-9999-9999999999b1","role":"authenticated"}',true);

-- fresh enrollment: next = first lesson, counts exclude the draft lesson
insert into results select 'fresh_next_is_first',
  (select next_lesson_id from public.my_library()) = 'e0000000-0000-0000-0000-0000000000b1';
insert into results select 'counts_published_only',
  (select total_lessons = 3 and required_lessons = 2 and percent = 0 from public.my_library());

-- complete lesson 1 (opened): next must move to lesson 2
select public.save_lesson_progress('e0000000-0000-0000-0000-0000000000b1', 0, 1, true);
insert into results select 'next_after_completed_last',
  (select next_lesson_id from public.my_library()) = 'e0000000-0000-0000-0000-0000000000b2';
insert into results select 'percent_50', (select percent = 50 and completed_lessons = 1 and completed_at is null from public.my_library());

-- open lesson 3 without completing: resume stays on lesson 3
select public.save_lesson_progress('e0000000-0000-0000-0000-0000000000b3', 0, 2, false);
insert into results select 'resume_unfinished_last',
  (select next_lesson_id from public.my_library()) = 'e0000000-0000-0000-0000-0000000000b3';

insert into results select 'quiz_marker_ids_only',
  (select array_agg(lesson_id) from public.course_quiz_lessons('c0000000-0000-0000-0000-0000000000b1'))
    = array['e0000000-0000-0000-0000-0000000000b2'::uuid];

-- another student sees nothing (not enrolled)
select set_config('request.jwt.claims','{"sub":"99999999-9999-9999-9999-9999999999b2","role":"authenticated"}',true);
insert into results select 'isolation_library', (select count(*) from public.my_library()) = 0;
insert into results select 'isolation_quiz_marker',
  (select count(*) from public.course_quiz_lessons('c0000000-0000-0000-0000-0000000000b1')) = 0;

reset role;
set local role anon;
do $$ begin
  begin perform public.my_library(); insert into results values ('anon_denied', false);
  exception when insufficient_privilege then insert into results values ('anon_denied', true); end;
end $$;
reset role;
select test, pass from results order by test;
rollback;
