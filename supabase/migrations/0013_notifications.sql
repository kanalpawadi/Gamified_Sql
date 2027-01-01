-- ============================================================================
-- 0013: Notifications — Mam → students (in-app bell + phone/PC push).
-- Additive and idempotent: safe to run more than once. Changes no existing table.
--
--   notifications        one row per message Mam sends
--   notification_seen    when each user last opened the bell
--   push_subscriptions   one row per browser that tapped "Allow"
--
-- Students read only messages for their own section. Browser push addresses are
-- never readable through the API: only the teacher-only functions return them.
-- ============================================================================

create table if not exists public.notifications (
  id              uuid primary key default gen_random_uuid(),
  created_by      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title           text not null check (char_length(btrim(title)) between 1 and 80),
  body            text not null default '' check (char_length(body) <= 300),
  target_sections text[] not null default '{}',   -- empty => all sections
  created_at      timestamptz not null default now(),
  pushed_at       timestamptz,                    -- set once, when the push is claimed
  push_sent       integer,
  push_failed     integer
);
create index if not exists notifications_created_idx on public.notifications(created_at desc);

create table if not exists public.notification_seen (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  seen_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  endpoint   text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  user_id    uuid not null references auth.users(id) on delete cascade,
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);

alter table public.notifications      enable row level security;
alter table public.notification_seen  enable row level security;
alter table public.push_subscriptions enable row level security;   -- no policies: functions only

-- ── Who a message reaches ───────────────────────────────────────────────────
create or replace function public.section_matches(p_targets text[], p_section text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(cardinality(p_targets), 0) = 0
      or exists (select 1 from unnest(p_targets) t
                  where lower(btrim(t)) = lower(btrim(p_section)));
$$;

create or replace function public.my_section()
returns text
language sql
stable
security definer
set search_path = public
as $$ select class_section from public.profiles where id = auth.uid() $$;

-- ── Policies ────────────────────────────────────────────────────────────────
drop policy if exists notif_select on public.notifications;
create policy notif_select on public.notifications
  for select to authenticated using (
    (select public.is_mam())
    or ((select public.is_approved_user())
        and public.section_matches(target_sections, (select public.my_section())))
  );

drop policy if exists notif_insert_mam on public.notifications;
create policy notif_insert_mam on public.notifications
  for insert to authenticated
  with check ((select public.is_mam()) and created_by = (select auth.uid()));

drop policy if exists notif_delete_mam on public.notifications;
create policy notif_delete_mam on public.notifications
  for delete to authenticated using ((select public.is_mam()));

drop policy if exists notif_seen_own on public.notification_seen;
create policy notif_seen_own on public.notification_seen
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.notifications, public.notification_seen, public.push_subscriptions from anon, authenticated;
grant select, delete on public.notifications to authenticated;
-- Only the message itself can be written; push results come from the functions below.
grant insert (title, body, target_sections) on public.notifications to authenticated;
grant select, insert, update on public.notification_seen to authenticated;

-- ── Marking the bell as read (uses the server clock: lab PC clocks are wrong) ─
create or replace function public.mark_notifications_seen()
returns timestamptz
language sql
security invoker
set search_path = public
as $$
  insert into public.notification_seen (user_id, seen_at) values (auth.uid(), now())
  on conflict (user_id) do update set seen_at = excluded.seen_at
  returning seen_at;
$$;

-- ── Student: turn push on / off for this browser ────────────────────────────
-- A browser has one push address. On a shared PC it moves to whoever turned it
-- on last, so the address is upserted here rather than through RLS.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
  -- Keep the 10 newest browsers per user.
  delete from public.push_subscriptions
   where user_id = auth.uid()
     and endpoint not in (
       select endpoint from public.push_subscriptions
        where user_id = auth.uid()
        order by (endpoint = p_endpoint) desc, updated_at desc limit 10);
end;
$$;

create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- ── Mam: how many students / devices a message would reach ──────────────────
create or replace function public.notification_reach(p_sections text[] default '{}')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_mam() then raise exception 'Only teachers can see this'; end if;
  return (
    select jsonb_build_object(
      'students', count(distinct p.id),
      'push_students', count(distinct s.user_id),
      'devices', count(s.endpoint))
    from public.profiles p
    left join public.push_subscriptions s on s.user_id = p.id
    where p.role = 'student' and p.is_approved = true
      and public.section_matches(p_sections, p.class_section)
  );
end;
$$;

-- ── Mam (through /api/send-push): claim a message and get its push addresses ─
-- pushed_at is set in the same step, so one message can never be pushed twice.
-- Returned as one JSON value, which the 1000-row API limit does not cut.
create or replace function public.claim_notification_push(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n public.notifications%rowtype;
begin
  if not public.is_mam() then raise exception 'Only teachers can send notifications'; end if;
  update public.notifications set pushed_at = now()
   where id = p_id and pushed_at is null
   returning * into v_n;
  if not found then raise exception 'This notification was already sent or no longer exists'; end if;
  return jsonb_build_object(
    'title', v_n.title,
    'body', v_n.body,
    'subscriptions', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
        from public.push_subscriptions s
        join public.profiles p on p.id = s.user_id
       where p.role = 'student' and p.is_approved = true
         and public.section_matches(v_n.target_sections, p.class_section)
    ), '[]'::jsonb));
end;
$$;

-- Stores the result and forgets browsers that no longer accept messages.
create or replace function public.finish_notification_push(
  p_id uuid, p_sent integer, p_failed integer, p_gone text[] default '{}')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_mam() then raise exception 'Only teachers can send notifications'; end if;
  update public.notifications set push_sent = p_sent, push_failed = p_failed where id = p_id;
  delete from public.push_subscriptions where endpoint = any(p_gone);
end;
$$;

revoke all on function public.section_matches(text[], text) from public, anon;
revoke all on function public.my_section() from public, anon;
revoke all on function public.mark_notifications_seen() from public, anon;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
revoke all on function public.delete_push_subscription(text) from public, anon;
revoke all on function public.notification_reach(text[]) from public, anon;
revoke all on function public.claim_notification_push(uuid) from public, anon;
revoke all on function public.finish_notification_push(uuid, integer, integer, text[]) from public, anon;
grant execute on function public.section_matches(text[], text) to authenticated;
grant execute on function public.my_section() to authenticated;
grant execute on function public.mark_notifications_seen() to authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;
grant execute on function public.notification_reach(text[]) to authenticated;
grant execute on function public.claim_notification_push(uuid) to authenticated;
grant execute on function public.finish_notification_push(uuid, integer, integer, text[]) to authenticated;

notify pgrst, 'reload schema';
