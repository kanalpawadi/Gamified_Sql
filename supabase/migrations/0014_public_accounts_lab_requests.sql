-- ============================================================================
-- SQLQuest — Migration 0014: public accounts + lab access requests
--
-- Anyone may join with Google and practise. Labs and tests stay locked until
-- Mam approves, exactly as before (is_approved_user() is unchanged).
--
-- 1. Closes a hole: a student could set is_approved on their own profile.
-- 2. Remembers how an account joined, and whether Mam declined its request.
-- 3. request_lab_access() for students, decline_lab_access() for Mam.
--
-- Existing accounts are NOT changed: no row's approval, PRN or section is
-- touched. Idempotent: safe to run more than once.
-- ============================================================================

alter table public.profiles add column if not exists joined_with      text;        -- 'prn' | 'google'; null = before 0014 (PRN)
alter table public.profiles add column if not exists lab_requested_at timestamptz;
alter table public.profiles add column if not exists lab_declined_at  timestamptz;

-- ── 1. Access fields can't be changed by the student ────────────────────────
-- SECURITY INVOKER on purpose (see 0002): current_user is 'authenticated' for a
-- direct client write, and the owner inside our SECURITY DEFINER functions.
create or replace function public.guard_profile_access_fields()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_mam() then
    if tg_op = 'INSERT' then
      new.role := 'student';
      new.is_approved := false;
    elsif new.is_approved is distinct from old.is_approved
       or new.prn is distinct from old.prn
       or new.class_section is distinct from old.class_section
       or new.joined_with is distinct from old.joined_with
       or new.lab_requested_at is distinct from old.lab_requested_at
       or new.lab_declined_at is distinct from old.lab_declined_at then
      raise exception 'Only your teacher can change lab access';
    end if;
  end if;
  if new.is_approved then new.lab_declined_at := null; end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_access on public.profiles;
create trigger profiles_guard_access
  before insert or update on public.profiles
  for each row execute function public.guard_profile_access_fields();

-- ── 2. New accounts ─────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_provider text := coalesce(new.raw_app_meta_data->>'provider', 'email');
  v_is_prn   boolean := coalesce(new.email, '') like '%@sqlquest.local';
  v_prn      text;
begin
  -- Password accounts with a real email stay closed until the site can send
  -- confirmation emails. Otherwise anyone could register someone else's address
  -- and keep the password after the owner later joins with Google.
  if v_provider = 'email' and not v_is_prn then
    raise exception 'Email sign-up is not open yet';
  end if;

  if v_is_prn then
    update auth.users
       set email_confirmed_at = coalesce(email_confirmed_at, now())
     where id = new.id;
    v_prn := nullif(lower(trim(new.raw_user_meta_data->>'prn')), '');
    -- A waiting Google request must never block the real PRN owner.
    update public.profiles
       set prn = null, lab_requested_at = null
     where prn = v_prn and joined_with = 'google' and is_approved = false;
  end if;

  insert into public.profiles (id, role, prn, full_name, class_section, is_approved, joined_with)
  values (
    new.id,
    'student',
    v_prn,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''),
    case when v_is_prn then nullif(trim(new.raw_user_meta_data->>'class_section'), '') end,
    false,
    case when v_is_prn then 'prn' else v_provider end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- ── 3. Ask for lab access / decline ─────────────────────────────────────────
create or replace function public.request_lab_access(
  p_class_section text,
  p_full_name text,
  p_prn text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me public.profiles;
  v_prn text := lower(trim(coalesce(p_prn, '')));
  v_name text := trim(coalesce(p_full_name, ''));
  v_section text := trim(coalesce(p_class_section, ''));
begin
  select * into me from public.profiles where id = auth.uid() for update;
  if not found then raise exception 'Not authenticated'; end if;
  if me.role <> 'student' then raise exception 'Only students can ask for lab access'; end if;
  if me.is_approved then raise exception 'You already have lab access'; end if;
  if length(v_name) not between 2 and 80 then raise exception 'Please enter your full name'; end if;
  if length(v_section) not between 1 and 40 then raise exception 'Please choose your section'; end if;

  -- A PRN account logs in with its PRN, so that can't change here.
  if me.joined_with is distinct from 'google' and me.prn is not null then v_prn := me.prn; end if;
  if v_prn !~ '^[a-z0-9._-]{3,40}$' then raise exception 'Please enter a valid PRN'; end if;
  if exists (select 1 from public.profiles where prn = v_prn and id <> me.id) then
    raise exception 'This PRN already has an account. Log in with that PRN, or ask your teacher.';
  end if;

  update public.profiles
     set full_name = v_name, prn = v_prn, class_section = v_section,
         lab_requested_at = now(), lab_declined_at = null
   where id = me.id;
end;
$$;

create or replace function public.decline_lab_access(p_target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_mam() then raise exception 'Only teachers can decline requests'; end if;
  -- A Google account gives the PRN back, so the real owner can still use it.
  update public.profiles
     set lab_declined_at = now(), lab_requested_at = null,
         prn = case when joined_with = 'google' then null else prn end
   where id = p_target_user_id and role = 'student' and is_approved = false;
  if not found then raise exception 'No waiting request for this student'; end if;
end;
$$;

revoke all on function public.request_lab_access(text, text, text) from public, anon;
revoke all on function public.decline_lab_access(uuid) from public, anon;
grant execute on function public.request_lab_access(text, text, text) to authenticated;
grant execute on function public.decline_lab_access(uuid) to authenticated;

notify pgrst, 'reload schema';
