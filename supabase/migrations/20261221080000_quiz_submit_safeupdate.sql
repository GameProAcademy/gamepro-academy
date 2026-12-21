-- Quiz: enviar respostas dava erro em produção (achado em 21/12/2026).
-- O Supabase liga o `safeupdate` nas conexões da API: `DELETE` sem `WHERE` é recusado
-- ("DELETE requires a WHERE clause"). A limpeza da tabela temporária da correção passa a usar
-- `where true`. Nenhuma tentativa foi gravada antes (0 em quiz_attempts): o erro desfazia tudo.
create or replace function public.submit_quiz(p_lesson_id uuid, p_answers jsonb, p_locale text default 'pt-BR')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_course uuid;
  v_quiz public.quizzes;
  v_used integer;
  v_total integer;
  v_correct integer;
  v_percent integer;
  v_passed boolean;
  v_reveal boolean;
  v_results jsonb;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  v_course := private.quiz_course(v_uid, p_lesson_id);
  if v_course is null then raise exception 'not enrolled' using errcode = '42501'; end if;
  select * into v_quiz from public.quizzes where lesson_id = p_lesson_id for share;
  if not found then raise exception 'no quiz' using errcode = 'P0002'; end if;

  -- Serialise attempts of the same user on the same quiz (max_attempts must hold under races).
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || p_lesson_id::text, 0));
  select count(*) into v_used from public.quiz_attempts where user_id = v_uid and lesson_id = p_lesson_id;
  if v_quiz.max_attempts is not null and v_used >= v_quiz.max_attempts then
    raise exception 'no attempts left' using errcode = '42501';
  end if;

  create temporary table if not exists pg_temp.quiz_graded (
    id uuid, position integer, right_ids uuid[], picked uuid[]
  ) on commit drop;
  delete from pg_temp.quiz_graded where true;
  insert into pg_temp.quiz_graded
  select q.id, q.position,
    coalesce(array(select o.id from public.quiz_options o where o.question_id = q.id and o.is_correct order by o.id), '{}'),
    coalesce(array(
      select distinct x::uuid from jsonb_array_elements_text(
        case when jsonb_typeof(p_answers -> q.id::text) = 'array' then p_answers -> q.id::text else '[]'::jsonb end
      ) x
      where x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        and exists (select 1 from public.quiz_options o2 where o2.id = x::uuid and o2.question_id = q.id)
      order by 1
    ), '{}')
  from public.quiz_questions q where q.lesson_id = p_lesson_id;

  select count(*), count(*) filter (where right_ids = picked and cardinality(right_ids) > 0)
    into v_total, v_correct from pg_temp.quiz_graded;

  if v_total = 0 then raise exception 'no quiz' using errcode = 'P0002'; end if;
  v_percent := round(100.0 * v_correct / v_total)::int;
  v_passed := v_percent >= v_quiz.pass_percent;

  insert into public.quiz_attempts (user_id, lesson_id, correct, total, percent, passed, answers)
    values (v_uid, p_lesson_id, v_correct, v_total, v_percent, v_passed, p_answers);

  if v_passed then
    insert into public.lesson_progress as lp (user_id, lesson_id, completed_at)
      values (v_uid, p_lesson_id, now())
      on conflict (user_id, lesson_id) do update
        set completed_at = coalesce(lp.completed_at, now()), updated_at = now();
    update public.enrollments set last_lesson_id = p_lesson_id, last_accessed_at = now()
      where user_id = v_uid and course_id = v_course;
  end if;

  v_reveal := v_passed or (v_quiz.max_attempts is not null and v_used + 1 >= v_quiz.max_attempts);

  select coalesce(jsonb_agg(jsonb_build_object(
      'question_id', g.id,
      'correct', g.right_ids = g.picked and cardinality(g.right_ids) > 0,
      'correct_option_ids', case when v_reveal then
        (select coalesce(jsonb_agg(o.id order by o.position), '[]'::jsonb) from public.quiz_options o where o.question_id = g.id and o.is_correct)
        else null end,
      'explanation', case when v_reveal then
        coalesce(
          (select t.explanation from public.quiz_question_translations t where t.question_id = g.id and t.locale = p_locale),
          (select t.explanation from public.quiz_question_translations t where t.question_id = g.id and t.locale = 'pt-BR'))
        else null end
    ) order by g.position), '[]'::jsonb)
    into v_results
    from pg_temp.quiz_graded g;

  return jsonb_build_object(
    'correct', v_correct, 'total', v_total, 'percent', v_percent, 'passed', v_passed,
    'attempts_used', v_used + 1, 'max_attempts', v_quiz.max_attempts,
    'pass_percent', v_quiz.pass_percent, 'results', v_results
  );
end;
$$;
