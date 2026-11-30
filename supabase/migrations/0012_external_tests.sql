-- ============================================================================
-- SQLQuest — Migration 0012: External Tests (chit-based, no schema given)
--
-- Mam enters "chits": each chit is a problem statement + a FIXED list of
-- questions (in order). When a student starts, the server hands them ONE chit.
-- Chits rotate: the least-used chit is picked (ties broken at random), and a
-- student who retakes gets a chit they have not had before when possible.
-- Students get no schema — they write their own CREATE TABLE / INSERT.
--
-- ADDITIVE ONLY, and only on Internal Tests objects (0009/0010): a `category`
-- column, a new 'chit' mode, one Mam-only table, one attempt column and a
-- replaced start_internal_test(). Existing fixed/random tests and labs behave
-- exactly as before. Idempotent. Requires 0009 and 0010.
-- ============================================================================

alter table public.internal_tests
  add column if not exists category text not null default 'internal';

do $$ begin
  alter table public.internal_tests
    add constraint internal_tests_category_chk check (category in ('internal', 'external'));
exception when duplicate_object then null; end $$;

-- Allow the new 'chit' mode (recreate the 0010 checks).
alter table public.internal_tests drop constraint if exists internal_tests_mode_chk;
alter table public.internal_tests
  add constraint internal_tests_mode_chk check (mode in ('fixed', 'random', 'chit'));

alter table public.internal_tests drop constraint if exists internal_tests_random_cfg_chk;
alter table public.internal_tests
  add constraint internal_tests_random_cfg_chk check (
    mode <> 'random'
    or (question_count is not null and question_count > 0
        and marks_per_question is not null and marks_per_question > 0)
  );

-- The chits: [{ "id", "title", "statement", "questions": [{ "id", "prompt", "marks" }] }].
-- Mam-only — a student only ever sees the one chit copied onto their attempt.
-- Model answers stay in internal_test_keys, keyed by question id.
create table if not exists public.internal_test_chits (
  test_id uuid primary key references public.internal_tests(id) on delete cascade,
  chits   jsonb not null default '[]'::jsonb
);

alter table public.internal_test_chits enable row level security;

drop policy if exists itchit_mam_all on public.internal_test_chits;
create policy itchit_mam_all on public.internal_test_chits
  for all using (public.is_mam()) with check (public.is_mam());

grant select, insert, update, delete on public.internal_test_chits to authenticated;

-- The chit this attempt got: { "id", "title", "statement" } (questions go in
-- internal_test_attempts.questions, exactly like random sets).
alter table public.internal_test_attempts
  add column if not exists chit jsonb;

-- start_internal_test(): same rules as 0010, plus one chit per student.
create or replace function public.start_internal_test(p_test_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_test      public.internal_tests%rowtype;
  v_section   text;
  v_attempt   public.internal_test_attempts%rowtype;
  v_used      integer;
  v_extra     integer;
  v_questions jsonb;
  v_chit      jsonb;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if not public.is_approved_user() then raise exception 'Only approved students can take tests'; end if;

  select * into v_test from public.internal_tests where id = p_test_id and published = true;
  if not found then raise exception 'Test not found or not published'; end if;

  select class_section into v_section from public.profiles where id = v_uid;
  if coalesce(array_length(v_test.target_sections, 1), 0) > 0
     and not exists (
       select 1 from unnest(v_test.target_sections) s
        where lower(trim(s)) = lower(trim(coalesce(v_section, '')))
     ) then
    raise exception 'This test is not assigned to your section';
  end if;

  -- Close any attempt whose time ran out while the student was away.
  update public.internal_test_attempts
     set submitted_at = deadline_at, auto_submitted = true
   where test_id = p_test_id and user_id = v_uid
     and submitted_at is null
     and deadline_at is not null and now() > deadline_at + interval '90 seconds';

  -- Resume an in-progress attempt (keeps the same question set / chit).
  select * into v_attempt from public.internal_test_attempts
   where test_id = p_test_id and user_id = v_uid and submitted_at is null
   order by attempt_no desc limit 1;

  if not found then
    select count(*) into v_used from public.internal_test_attempts
     where test_id = p_test_id and user_id = v_uid;
    select coalesce(max(extra), 0) into v_extra from public.internal_test_extra_attempts
     where test_id = p_test_id and user_id = v_uid;

    if v_used >= 1 + v_extra then
      raise exception 'No attempts left for this test. Ask your teacher if there was a problem.';
    end if;

    if v_test.mode = 'random' then
      -- Spread evenly: rank questions randomly inside each topic, give each
      -- topic a random order, then take round 1 (rn = 1) across all topics,
      -- round 2, … until question_count is reached.
      with pool as (
        select q.value as item,
               coalesce(nullif(trim(q.value->>'topic'), ''), 'General') as topic,
               q.ordinality as pos
          from public.internal_test_pools p,
               jsonb_array_elements(p.questions) with ordinality as q(value, ordinality)
         where p.test_id = p_test_id
           and coalesce(trim(q.value->>'prompt'), '') <> ''
      ),
      topics as (
        select topic, random() as topic_order from (select distinct topic from pool) t
      ),
      ranked as (
        select pool.item, pool.topic,
               row_number() over (partition by pool.topic order by random()) as rn,
               topics.topic_order
          from pool join topics using (topic)
      ),
      picked as (
        select item, topic, row_number() over (order by rn, topic_order) as seq
          from ranked
         order by rn, topic_order
         limit v_test.question_count
      )
      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', item->>'id',
                 'topic', topic,
                 'prompt', item->>'prompt',
                 'marks', v_test.marks_per_question
               ) order by seq), '[]'::jsonb)
        into v_questions
        from picked;

      if jsonb_array_length(v_questions) = 0 then
        raise exception 'This test has no questions yet. Please tell your teacher.';
      end if;

    elsif v_test.mode = 'chit' then
      -- One start at a time per test, so the rotation count stays exact.
      perform pg_advisory_xact_lock(hashtext('itest-chit:' || p_test_id::text));

      with chits as (
        select c.value as chit
          from public.internal_test_chits p,
               jsonb_array_elements(p.chits) as c(value)
         where p.test_id = p_test_id
           and jsonb_typeof(c.value->'questions') = 'array'
           and jsonb_array_length(c.value->'questions') > 0
      ),
      used as (
        select a.chit->>'id' as chit_id, count(*) as n
          from public.internal_test_attempts a
         where a.test_id = p_test_id and a.chit is not null
         group by 1
      ),
      mine as (
        select distinct a.chit->>'id' as chit_id
          from public.internal_test_attempts a
         where a.test_id = p_test_id and a.user_id = v_uid and a.chit is not null
      )
      select chits.chit into v_chit
        from chits
        left join used on used.chit_id = chits.chit->>'id'
       order by (exists (select 1 from mine where mine.chit_id = chits.chit->>'id')),
                coalesce(used.n, 0),
                random()
       limit 1;

      if v_chit is null then
        raise exception 'This test has no chits yet. Please tell your teacher.';
      end if;

      select coalesce(jsonb_agg(
               jsonb_build_object(
                 'id', q.value->>'id',
                 'prompt', q.value->>'prompt',
                 'marks', coalesce((q.value->>'marks')::numeric, 0)
               ) order by q.ordinality), '[]'::jsonb)
        into v_questions
        from jsonb_array_elements(v_chit->'questions') with ordinality as q(value, ordinality);

      v_chit := jsonb_build_object(
        'id', v_chit->>'id',
        'title', coalesce(v_chit->>'title', ''),
        'statement', coalesce(v_chit->>'statement', '')
      );
    end if;

    insert into public.internal_test_attempts (test_id, user_id, attempt_no, deadline_at, questions, chit)
    values (
      p_test_id, v_uid, v_used + 1,
      case when v_test.duration_minutes is null then null
           else now() + make_interval(mins => v_test.duration_minutes) end,
      v_questions,
      v_chit
    )
    returning * into v_attempt;
  end if;

  return jsonb_build_object('attempt', to_jsonb(v_attempt), 'server_now', now());
end;
$$;

revoke all on function public.start_internal_test(uuid) from public, anon;
grant execute on function public.start_internal_test(uuid) to authenticated;

notify pgrst, 'reload schema';
