-- =====================================================================================
-- Quizzes (one per lesson) + gamification (XP, levels, badges, opt-in leaderboard).
-- Students never read questions/options tables directly: correctness stays server-side and is
-- only reachable through get_quiz / submit_quiz (security definer, enrollment-checked).
-- XP is DERIVED from facts already recorded (completions, passed quizzes, completed courses,
-- certificates): there is no client-writable points ledger to tamper with.
-- =====================================================================================

create table public.quizzes (
  lesson_id uuid primary key references public.lessons (id) on delete cascade,
  pass_percent integer not null default 70 check (pass_percent between 1 and 100),
  max_attempts integer check (max_attempts is null or max_attempts between 1 and 50),
  updated_at timestamptz not null default now()
);
create trigger quizzes_touch before update on public.quizzes
  for each row execute function private.touch_updated_at();

create table public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.quizzes (lesson_id) on delete cascade,
  position integer not null,
  kind text not null default 'single' check (kind in ('single', 'multiple')),
  unique (lesson_id, position) deferrable initially deferred
);

create table public.quiz_question_translations (
  question_id uuid not null references public.quiz_questions (id) on delete cascade,
  locale public.locale_code not null,
  prompt text not null check (char_length(prompt) between 1 and 2000),
  explanation text check (char_length(explanation) <= 2000),
  primary key (question_id, locale)
);

create table public.quiz_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.quiz_questions (id) on delete cascade,
  position integer not null,
  is_correct boolean not null default false,
  unique (question_id, position) deferrable initially deferred
);

create table public.quiz_option_translations (
  option_id uuid not null references public.quiz_options (id) on delete cascade,
  locale public.locale_code not null,
  label text not null check (char_length(label) between 1 and 500),
  primary key (option_id, locale)
);

create table public.quiz_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- References the lesson (not the quiz): re-saving a quiz in the editor keeps attempt history.
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  correct integer not null check (correct >= 0),
  total integer not null check (total >= 0),
  percent integer not null check (percent between 0 and 100),
  passed boolean not null,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index quiz_attempts_user_lesson_idx on public.quiz_attempts (user_id, lesson_id);
create index quiz_attempts_lesson_idx on public.quiz_attempts (lesson_id);

alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_question_translations enable row level security;
alter table public.quiz_options enable row level security;
alter table public.quiz_option_translations enable row level security;
alter table public.quiz_attempts enable row level security;

-- Only attempts are readable (own rows). Everything else: RPC only. Admin writes use the API's
-- service role (bypasses RLS) after server-side permission checks.
create policy quiz_attempts_select_own on public.quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- A lesson with a quiz can only be completed by passing it.
-- ---------------------------------------------------------------------------
create or replace function private.require_quiz_pass()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.completed_at is not null
     and (tg_op = 'INSERT' or old.completed_at is null)
     and exists (select 1 from public.quiz_questions q where q.lesson_id = new.lesson_id)
     and not exists (
       select 1 from public.quiz_attempts a
       where a.user_id = new.user_id and a.lesson_id = new.lesson_id and a.passed
     ) then
    raise exception 'quiz required' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger lesson_progress_require_quiz before insert or update on public.lesson_progress
  for each row execute function private.require_quiz_pass();

-- Enrollment + publication check shared by the quiz RPCs. Returns the course id or null.
create or replace function private.quiz_course(p_uid uuid, p_lesson_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.course_id
  from public.lessons l
  join public.modules m on m.id = l.module_id and m.status = 'published'
  join public.courses c on c.id = m.course_id and c.status = 'published'
  join public.enrollments e on e.course_id = m.course_id
  where l.id = p_lesson_id and l.status = 'published'
    and e.user_id = p_uid and e.status in ('active', 'completed');
$$;

-- ---------------------------------------------------------------------------
-- get_quiz: questions + options WITHOUT correctness, in the requested locale (fallback pt-BR).
-- ---------------------------------------------------------------------------
create or replace function public.get_quiz(p_lesson_id uuid, p_locale text default 'pt-BR')
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_quiz public.quizzes;
  v_used integer;
  v_best integer;
  v_passed boolean;
  v_questions jsonb;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if private.quiz_course(v_uid, p_lesson_id) is null then
    raise exception 'not enrolled' using errcode = '42501';
  end if;
  select * into v_quiz from public.quizzes where lesson_id = p_lesson_id;
  if not found then return null; end if;

  select count(*), max(percent), coalesce(bool_or(passed), false)
    into v_used, v_best, v_passed
    from public.quiz_attempts where user_id = v_uid and lesson_id = p_lesson_id;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id,
      'kind', q.kind,
      'prompt', coalesce(qt.prompt, qd.prompt),
      'options', (
        select coalesce(jsonb_agg(jsonb_build_object(
            'id', o.id, 'label', coalesce(ot.label, od.label)) order by o.position), '[]'::jsonb)
        from public.quiz_options o
        left join public.quiz_option_translations ot on ot.option_id = o.id and ot.locale = p_locale
        left join public.quiz_option_translations od on od.option_id = o.id and od.locale = 'pt-BR'
        where o.question_id = q.id
      )) order by q.position), '[]'::jsonb)
    into v_questions
    from public.quiz_questions q
    left join public.quiz_question_translations qt on qt.question_id = q.id and qt.locale = p_locale
    left join public.quiz_question_translations qd on qd.question_id = q.id and qd.locale = 'pt-BR'
    where q.lesson_id = p_lesson_id;

  if jsonb_array_length(v_questions) = 0 then return null; end if;

  return jsonb_build_object(
    'pass_percent', v_quiz.pass_percent,
    'max_attempts', v_quiz.max_attempts,
    'attempts_used', v_used,
    'best_percent', v_best,
    'passed', v_passed,
    'questions', v_questions
  );
end;
$$;
revoke execute on function public.get_quiz(uuid, text) from public, anon;
grant execute on function public.get_quiz(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- submit_quiz: server-side grading. p_answers = {"<question_id>": ["<option_id>", ...]}.
-- A question is correct only when the selected set equals the correct set.
-- Correct options/explanations are revealed only after a pass or when no attempts remain.
-- ---------------------------------------------------------------------------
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
  delete from pg_temp.quiz_graded;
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
revoke execute on function public.submit_quiz(uuid, jsonb, text) from public, anon;
grant execute on function public.submit_quiz(uuid, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: replace a lesson's whole quiz atomically (called by the API with the service role).
-- doc = {pass_percent, max_attempts, questions:[{kind, translations:{loc:{prompt,explanation}},
--        options:[{is_correct, translations:{loc:{label}}}]}]}. Empty questions removes the quiz.
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_quiz(p_lesson_id uuid, p_doc jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  q jsonb; o jsonb; loc text; v_qid uuid; v_oid uuid; qi integer := 0; oi integer;
begin
  if not exists (select 1 from public.lessons where id = p_lesson_id) then
    raise exception 'lesson not found' using errcode = 'P0002';
  end if;
  delete from public.quizzes where lesson_id = p_lesson_id; -- cascades questions/options; attempts are kept
  if p_doc is null or jsonb_array_length(coalesce(p_doc -> 'questions', '[]'::jsonb)) = 0 then
    return;
  end if;
  insert into public.quizzes (lesson_id, pass_percent, max_attempts)
    values (p_lesson_id, coalesce((p_doc ->> 'pass_percent')::int, 70), nullif(p_doc ->> 'max_attempts', '')::int);
  for q in select * from jsonb_array_elements(p_doc -> 'questions') loop
    qi := qi + 1;
    insert into public.quiz_questions (lesson_id, position, kind)
      values (p_lesson_id, qi, coalesce(q ->> 'kind', 'single')) returning id into v_qid;
    for loc in select jsonb_object_keys(coalesce(q -> 'translations', '{}'::jsonb)) loop
      if nullif(btrim(q -> 'translations' -> loc ->> 'prompt'), '') is not null then
        insert into public.quiz_question_translations (question_id, locale, prompt, explanation)
          values (v_qid, loc, q -> 'translations' -> loc ->> 'prompt',
                  nullif(btrim(q -> 'translations' -> loc ->> 'explanation'), ''));
      end if;
    end loop;
    oi := 0;
    for o in select * from jsonb_array_elements(coalesce(q -> 'options', '[]'::jsonb)) loop
      oi := oi + 1;
      insert into public.quiz_options (question_id, position, is_correct)
        values (v_qid, oi, coalesce((o ->> 'is_correct')::boolean, false)) returning id into v_oid;
      for loc in select jsonb_object_keys(coalesce(o -> 'translations', '{}'::jsonb)) loop
        if nullif(btrim(o -> 'translations' -> loc ->> 'label'), '') is not null then
          insert into public.quiz_option_translations (option_id, locale, label)
            values (v_oid, loc, o -> 'translations' -> loc ->> 'label');
        end if;
      end loop;
    end loop;
  end loop;
end;
$$;
revoke execute on function public.admin_save_quiz(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.admin_save_quiz(uuid, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Gamification (derived). Weights are documented in docs/product/GAMIFICATION.md.
-- ---------------------------------------------------------------------------
create or replace function private.xp_facts(p_uid uuid)
returns table (lessons integer, quizzes_passed integer, quizzes_perfect integer, courses integer,
               certificates integer, active_days integer)
language sql stable security definer set search_path = ''
as $$
  select
    (select count(*)::int from public.lesson_progress lp
       join public.lessons l on l.id = lp.lesson_id and l.status = 'published'
       where lp.user_id = p_uid and lp.completed_at is not null),
    (select count(distinct a.lesson_id)::int from public.quiz_attempts a where a.user_id = p_uid and a.passed),
    (select count(distinct a.lesson_id)::int from public.quiz_attempts a where a.user_id = p_uid and a.percent = 100),
    (select count(*)::int from public.course_progress cp where cp.user_id = p_uid and cp.percent = 100 and cp.required_lessons > 0),
    (select count(*)::int from public.certificates c where c.user_id = p_uid and c.revoked_at is null),
    (select count(distinct (lp.completed_at at time zone 'UTC')::date)::int from public.lesson_progress lp
       where lp.user_id = p_uid and lp.completed_at is not null);
$$;

create or replace function private.xp_of(p_uid uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select f.lessons * 10 + f.quizzes_passed * 25 + f.quizzes_perfect * 15 + f.courses * 100 + f.certificates * 50
  from private.xp_facts(p_uid) f;
$$;

create or replace function public.my_gamification()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  f record;
  v_xp integer;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into f from private.xp_facts(v_uid);
  v_xp := private.xp_of(v_uid);
  return jsonb_build_object(
    'xp', v_xp,
    'facts', to_jsonb(f),
    'badges', jsonb_build_object(
      'first_lesson', f.lessons >= 1,
      'ten_lessons', f.lessons >= 10,
      'first_quiz', f.quizzes_passed >= 1,
      'perfect_quiz', f.quizzes_perfect >= 1,
      'first_course', f.courses >= 1,
      'three_courses', f.courses >= 3,
      'certified', f.certificates >= 1,
      'regular', f.active_days >= 5
    ),
    'leaderboard_opt_in', (select p.leaderboard_opt_in from public.profiles p where p.id = v_uid)
  );
end;
$$;
revoke execute on function public.my_gamification() from public, anon;
grant execute on function public.my_gamification() to authenticated;

-- Opt-in leaderboard: only display names of people who chose to appear; never e-mails or ids.
create or replace function public.leaderboard(p_limit integer default 20)
returns table (rank bigint, display_name text, xp integer, is_me boolean)
language sql stable security definer set search_path = ''
as $$
  with ranked as (
    select p.id, coalesce(nullif(btrim(p.display_name), ''), 'Jogador') as display_name,
           private.xp_of(p.id) as xp
    from public.profiles p where p.leaderboard_opt_in
  )
  select rank() over (order by r.xp desc), r.display_name, r.xp, r.id = (select auth.uid())
  from ranked r where r.xp > 0
  order by r.xp desc, r.display_name
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
$$;
revoke execute on function public.leaderboard(integer) from public, anon;
grant execute on function public.leaderboard(integer) to authenticated;

-- Profile owners may toggle their own opt-in (existing profiles update policy covers own row).
