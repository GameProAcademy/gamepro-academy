-- Quizzes (server-side grading, no answer leak, completion gate, attempts) + gamification. Rollback.
begin;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
 ('99999999-9999-9999-9999-999999999991','00000000-0000-0000-0000-000000000000','authenticated','authenticated','quiz1@test.local', now()),
 ('99999999-9999-9999-9999-999999999992','00000000-0000-0000-0000-000000000000','authenticated','authenticated','quiz2@test.local', now());
update public.profiles set display_name = 'Quiz Um', leaderboard_opt_in = true where id = '99999999-9999-9999-9999-999999999991';
insert into public.courses (id, slug, status, certificate_enabled) values ('c0000000-0000-0000-0000-0000000000a1','quiz-curso','published', true);
insert into public.course_translations (course_id, locale, status, title) values ('c0000000-0000-0000-0000-0000000000a1','pt-BR','published','Curso Quiz');
insert into public.modules (id, course_id, position, status) values ('d0000000-0000-0000-0000-0000000000a1','c0000000-0000-0000-0000-0000000000a1',1,'published');
insert into public.lessons (id, module_id, position, status) values ('e0000000-0000-0000-0000-0000000000a1','d0000000-0000-0000-0000-0000000000a1',1,'published');
insert into public.enrollments (user_id, course_id) values ('99999999-9999-9999-9999-999999999991','c0000000-0000-0000-0000-0000000000a1');
select public.admin_save_quiz('e0000000-0000-0000-0000-0000000000a1', '{
  "pass_percent": 100, "max_attempts": 3,
  "questions": [
    {"kind":"single","translations":{"pt-BR":{"prompt":"Qual mapa?","explanation":"Porque sim."},"en":{"prompt":"Which map?"}},
     "options":[{"is_correct":true,"translations":{"pt-BR":{"label":"Mirage"}}},{"is_correct":false,"translations":{"pt-BR":{"label":"Nuke"}}}]},
    {"kind":"multiple","translations":{"pt-BR":{"prompt":"Granadas?"}},
     "options":[{"is_correct":true,"translations":{"pt-BR":{"label":"Smoke"}}},{"is_correct":true,"translations":{"pt-BR":{"label":"Flash"}}},{"is_correct":false,"translations":{"pt-BR":{"label":"AWP"}}}]}
  ]}'::jsonb);
create temp table results (test text, pass boolean) on commit drop;
create temp table ids (k text, v uuid) on commit drop;
insert into ids select 'q1', id from public.quiz_questions where lesson_id = 'e0000000-0000-0000-0000-0000000000a1' and position = 1;
insert into ids select 'q2', id from public.quiz_questions where lesson_id = 'e0000000-0000-0000-0000-0000000000a1' and position = 2;
insert into ids select 'q1_right', o.id from public.quiz_options o where o.question_id = (select v from ids where k='q1') and o.is_correct;
insert into ids select 'q1_wrong', o.id from public.quiz_options o where o.question_id = (select v from ids where k='q1') and not o.is_correct;
insert into ids select 'q2_r' || o.position, o.id from public.quiz_options o where o.question_id = (select v from ids where k='q2') and o.is_correct;
grant all on results, ids to anon, authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"99999999-9999-9999-9999-999999999991","role":"authenticated"}',true);
insert into results select 'student_cannot_read_options_table', (select count(*) from public.quiz_options) = 0;
insert into results select 'get_quiz_has_no_correctness', (select public.get_quiz('e0000000-0000-0000-0000-0000000000a1','en')::text !~ 'is_correct');
insert into results select 'get_quiz_locale_fallback', (select public.get_quiz('e0000000-0000-0000-0000-0000000000a1','en') -> 'questions' -> 0 ->> 'prompt') = 'Which map?'
  and (select public.get_quiz('e0000000-0000-0000-0000-0000000000a1','en') -> 'questions' -> 1 ->> 'prompt') = 'Granadas?';
do $$ begin
  begin perform public.save_lesson_progress('e0000000-0000-0000-0000-0000000000a1', 0, 1, true); insert into results values ('cannot_complete_without_pass', false);
  exception when insufficient_privilege then insert into results values ('cannot_complete_without_pass', true); end;
end $$;
insert into results select 'wrong_answer_fails_and_hides_key',
  (select (r ->> 'passed')::boolean = false and r -> 'results' -> 0 -> 'correct_option_ids' = 'null'::jsonb
   from (select public.submit_quiz('e0000000-0000-0000-0000-0000000000a1',
     jsonb_build_object((select v from ids where k='q1')::text, jsonb_build_array((select v from ids where k='q1_wrong')),
                        (select v from ids where k='q2')::text, jsonb_build_array((select v from ids where k='q2_r1')))) r) x);
insert into results select 'partial_multiple_is_wrong',
  (select (r ->> 'correct')::int = 1 from (select public.submit_quiz('e0000000-0000-0000-0000-0000000000a1',
     jsonb_build_object((select v from ids where k='q1')::text, jsonb_build_array((select v from ids where k='q1_right')),
                        (select v from ids where k='q2')::text, jsonb_build_array((select v from ids where k='q2_r1')))) r) x);
insert into results select 'right_answer_passes_and_completes',
  (select (r ->> 'passed')::boolean and (r ->> 'percent')::int = 100 and jsonb_array_length(r -> 'results' -> 0 -> 'correct_option_ids') = 1
   from (select public.submit_quiz('e0000000-0000-0000-0000-0000000000a1',
     jsonb_build_object((select v from ids where k='q1')::text, jsonb_build_array((select v from ids where k='q1_right')),
                        (select v from ids where k='q2')::text, jsonb_build_array((select v from ids where k='q2_r1'), (select v from ids where k='q2_r2'))) ) r) x);
-- separate statement: the RPC's write is visible only to later statements' snapshots
insert into results select 'pass_marks_lesson_complete', exists (select 1 from public.lesson_progress where lesson_id = 'e0000000-0000-0000-0000-0000000000a1' and completed_at is not null);
do $$ begin
  begin perform public.submit_quiz('e0000000-0000-0000-0000-0000000000a1', '{}'::jsonb); insert into results values ('max_attempts_enforced', false);
  exception when insufficient_privilege then insert into results values ('max_attempts_enforced', true); end;
end $$;
insert into results select 'own_attempts_visible', (select count(*) from public.quiz_attempts) = 3;
insert into results select 'xp_derived', (select (g ->> 'xp')::int = 10 + 25 + 15 + 100 and (g -> 'badges' ->> 'perfect_quiz')::boolean
   and (g -> 'badges' ->> 'first_course')::boolean from (select public.my_gamification() g) x);
insert into results select 'leaderboard_opt_in_only', (select count(*) = 1 and bool_and(is_me) and bool_and(display_name = 'Quiz Um') from public.leaderboard(10));
select set_config('request.jwt.claims','{"sub":"99999999-9999-9999-9999-999999999992","role":"authenticated"}',true);
do $$ begin
  begin perform public.get_quiz('e0000000-0000-0000-0000-0000000000a1'); insert into results values ('not_enrolled_blocked', false);
  exception when insufficient_privilege then insert into results values ('not_enrolled_blocked', true); end;
end $$;
insert into results select 'other_user_cannot_see_attempts', (select count(*) from public.quiz_attempts) = 0;
reset role;
set local role anon;
do $$ begin
  begin perform public.my_gamification(); insert into results values ('anon_no_gamification', false);
  exception when others then insert into results values ('anon_no_gamification', true); end;
end $$;
reset role;
select * from results;
rollback;
