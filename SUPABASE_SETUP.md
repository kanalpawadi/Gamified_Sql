# SQLQuest — Supabase Backend Setup & Deploy

This build adds a Supabase (Postgres + Auth) backend to SQLQuest while keeping it
a **static frontend** (no serverless functions). All calls run client-side with
the anon key; **Row Level Security is the security boundary.**

---

## ⚠️ 1. One required dashboard step (do this first)

Auth uses **synthetic emails** (`<prn>@sqlquest.local`) that can't receive mail,
so Supabase's default "confirm your email" flow will block every login.

**Turn on auto-confirm:**

> Supabase Dashboard → **Authentication** → **Sign In / Providers** → **Email** →
> turn **OFF** “Confirm email” (equivalently, enable auto-confirm) → **Save**.

Until you do this, sign-up returns *“Account created but no session returned…”*
and sign-in fails. (Verified against your project: `mailer_autoconfirm` is
currently `false`.)

Nothing else in the dashboard needs changing — signups are enabled and the Email
provider is on.

---

## 2. What's already done

- **Schema + RLS applied** to your database (`db.vgbpqdnwrlfuzhmtaqij…`) via the
  migrations in [`supabase/migrations/`](supabase/migrations/):
  - `0001_init.sql` — tables, `is_mam()`, signup trigger, `redeem_mam_invite()`, RLS, seed invite codes.
  - `0002_prevent_role_change.sql` — blocks students from self-promoting to teacher.
  - `0003_grants.sql` — explicit table/sequence grants for `anon` / `authenticated`.
  - `0004_student_approval.sql` — adds `is_approved` column to profiles and `set_student_approval()` RPC.
  - `0005_reset_student_password.sql` — SECURITY DEFINER RPC `reset_student_password()` allowing Mam (instructors) to reset student passwords manually.
- **`.env`** is filled in with your project URL + anon key (git-ignored). See
  `.env.example` for the shape. On a fresh checkout, copy and fill it.
- **Dependencies** `@supabase/supabase-js` and `jspdf` are installed.

Verified live (in a rolled-back transaction — no test data persisted): signup
trigger → profile, invite-code redemption → `mam`, `is_mam()`, per-student RLS
isolation (a student sees only their own rows; Mam sees all), and the
self-promotion block.

---

## 3. Teacher (Mam) invite codes

Two one-time codes are seeded (single use each):

```
MAM-KP-7Q2F9X
MAM-KP-3H8LM2
```

Create a teacher account: **Teacher (Mam)** tab → full name, a login ID
(e.g. `mam.kpatil`), password, and one code. Add more codes anytime:

```sql
insert into public.mam_invite_codes (code) values ('MAM-KP-NEWCODE1');
```

A student who already has a login can be upgraded via **Teacher (Mam) →
“Already have a login? Upgrade it with an invite code.”**

---

## 4. Roles & flows

- **Students** sign up with **PRN** (e.g. `24uad025`) + password + full name +
  class/section. They land in the Quest app, plus **Labs** and **Certificates** tabs.
- **Mam** lands in the **Teacher Dashboard**: a class-progress table (name, PRN,
  section, solved/attempted, mastery %, labs completed vs assigned, badges, last
  active) and a **Lab Experiment** creator/manager.
- PRN and login IDs are normalised to lowercase and mapped to
  `<value>@sqlquest.local` internally.

---

## 5. Local development

```bash
npm install
npm run dev      # http://localhost:3001
```

`npm run build` type-checks (`tsc`) and produces the static `dist/`.

---

## 6. Deploy on Vercel (static)

1. Import the repo. **Set the Vercel “Root Directory” to `Gamified_Sql`** (the
   Vite project + `vercel.json` live in this subfolder).
2. Framework preset: **Vite** (auto). Build `npm run build`, output `dist`
   (already in `vercel.json`).
3. Add environment variables (Project → Settings → Environment Variables):
   - `VITE_SUPABASE_URL = https://YOUR_PROJECT_REF.supabase.co`
   - `VITE_SUPABASE_ANON_KEY = <your anon public key>`
   - `GROQ_API_KEY = <your Groq key>` — **server-only** (no `VITE_` prefix), used
     by `api/grade-internal-test.ts` for Internal Test AI grading. Optional:
     `GROQ_MODEL` (default `openai/gpt-oss-120b`).
   - `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` — **server-only**, for phone/PC
     notifications (section 11).
4. Deploy. The serverless functions are `api/grade-internal-test.ts` (AI grading)
   and `api/send-push.ts` (notifications); everything else is static.

> The anon key is meant to be public (shipped in the client). Security comes from
> RLS, which is why the policies matter.

---

## 7. Trust model & caveats (inherent to zero-backend grading)

- **Lab reference SQL is delivered to the client.** Grading runs in the browser
  (`sql.js`) by executing the student's query *and* the reference query and
  diffing them with the existing `computeDiff` comparator — so the reference SQL
  must reach the client. This is identical to how the existing question bank
  already ships every `solutionSQL`. If you ever need hidden answers, that would
  require server-side grading (an edge function), which this design intentionally
  avoids.
- **Badges & certificates are client-asserted.** The browser detects lab
  completion / milestones and inserts the rows (RLS restricts them to the
  student's own `user_id`; unique constraints make issuance idempotent). A
  determined student could forge these client-side. Preventing that also requires
  server-side grading. Milestone certificate thresholds: **40** basic, **20**
  intermediate, **12** advanced questions solved.

---

## 8. Progress model (what lives where)

- **Supabase = source of truth** for graded progress: every attempt →
  `question_attempts`; `completedIds`, per-tag mastery, and an XP baseline are
  **derived from it on load** (cross-device, teacher-visible).
- **localStorage (per user)** keeps device-local gamification only — XP running
  total, streaks, query drafts, weak-tag/stuck hints — and is cleared when a
  different account logs in on the same browser.


---

## 9. Internal Tests (migration `0009_internal_tests.sql`)

Mam-authored tests with hidden answer keys, AI grading and Mam review. Purely
additive — no existing table, policy or function is changed.

- **Apply:** Supabase Dashboard → SQL Editor → paste `0009_internal_tests.sql` → Run (idempotent).
- **Answer keys** live in `internal_test_keys` (Mam-only RLS) — never sent to students.
- **Student answers** are written only via `start_internal_test()` /
  `save_internal_test_answers()`, which enforce section, approval, 1 attempt
  (+ Mam-granted extras via `grant_internal_test_attempt()`) and the time limit
  (server clock, 90 s grace).
- **Grading:** Mam clicks *Grade with AI* → `/api/grade-internal-test` calls Groq
  with Mam's own session token (no service-role key; RLS applies) and stores
  AI marks in `internal_test_grades`. The AI is told to grade **only constraints
  & keys** and ignore data types / syntax. Mam reviews/adjusts and approves.
- **Release:** students see a grade only when it's reviewed **and** the test's
  *Release results* toggle is on.
- **Local dev:** put `GROQ_API_KEY=...` in `.env`; `npm run dev` serves `/api/*`
  through a dev-only Vite middleware (no `vercel dev` needed).

## 10. External Tests — chits (migration `0012_external_tests.sql`)

Lab-exam style tests. Mam pastes **chits**: each chit has a problem statement and a
fixed, ordered list of questions, plus an optional **correct query** per question.
Each student gets **one** chit; students get **no schema** and create their own
tables in a Workbench-style editor.

- **Apply:** SQL Editor → paste `0012_external_tests.sql` → Run (idempotent; needs 0009 + 0010).
  Adds `internal_tests.category` (`internal`/`external`), mode `chit`, the Mam-only
  `internal_test_chits` table, `internal_test_attempts.chit`, and replaces
  `start_internal_test()` (fixed/random behaviour unchanged).
- **Chit assignment:** server-side in `start_internal_test()` — the least-used chit
  (ties random), serialized with an advisory lock so rotation stays even; a retake
  gets a chit the student hasn't had. Resume keeps the same chit.
- **Correct queries** are stored in `internal_test_keys` (Mam-only). For chit tests
  the grader sends them to the AI as a *reference* (any equivalent query gets
  full marks), together with the chit statement and the student's own
  "Tables & data" script (`answers.__setup`).
- **Workbench** (`src/engine/workbench.ts`): one in-browser SQLite DB per session;
  translates common MySQL/Oracle syntax (AUTO_INCREMENT, ENUM, ENGINE=, SHOW TABLES,
  DESC, SYSDATE, DUAL, NVL, TRUNCATE…). PL/SQL / stored procedures are detected and
  reported as "saved, not run" — they are graded from the text. Running is only for
  the student's checking; the saved text is what gets marked.
- **Chit paste format:** `Chit 1: Title` (or `Question 1`, `Slip 2`, `Set A`), statement
  lines, numbered/lettered questions (`1.`, `a)`, `(i)`), optional `[5]` marks,
  optional `Answer:` lines after a question. Everything is editable after parsing.

---

## 11. Notifications (migration `0013_notifications.sql`)

Mam → **📣 Notify** sends one message to all students or chosen sections. Every
approved student sees it under the 🔔 bell (last 14 days). Students who tapped
**Turn on** also get it on that phone or PC, even with the site closed.

- **Apply:** SQL Editor → paste `0013_notifications.sql` → Run (idempotent; needs
  0004 + 0006). Until then the bell stays hidden.
- **Keys:** `npx web-push generate-vapid-keys` once, then set `VAPID_PUBLIC_KEY` and
  `VAPID_PRIVATE_KEY` in Vercel and redeploy. Without them only the in-app bell
  works. Never change them later: every student would have to turn it on again.
- **iPhone/iPad:** push works only after Share → “Add to Home Screen” (iOS 16.4+).
- **Security:** `api/send-push.ts` acts with Mam's own session (no service-role key).
  Push addresses are readable only through teacher-only functions, only real push
  services are contacted, and each message can be pushed once.
- `public/sw.js` only shows notifications; it does not cache the site.

---

## 12. Public site, Google login, lab requests (migration `0014_public_accounts_lab_requests.sql`)

Anyone can read the questions at `/` and `/questions`. Running a query needs a login.
Anyone with an account can practise; **labs and tests open only after Mam approves**.

- **Apply 0014 before deploying this code**, when no lab or exam is running (idempotent;
  existing accounts are not changed). It also stops a student from approving their own account.
- **Requests:** a Google user opens Labs, enters name, PRN and section, and waits. Mam sees it
  under **Accept Students** and accepts or declines. People who only practise are not in
  Mam's lists, only in the "Public Learners" count.
- **Google login** (the button stays hidden until this is done):
  1. Google Cloud Console → create a project → **OAuth consent screen** → External → publish.
  2. **Credentials** → Create OAuth client ID → Web application. Authorized redirect URI:
     `https://vgbpqdnwrlfuzhmtaqij.supabase.co/auth/v1/callback`
  3. Supabase → Authentication → URL Configuration → Site URL `https://sqlquestbykp.vercel.app`,
     Redirect URLs: add `https://sqlquestbykp.vercel.app/auth/callback` and
     `http://localhost:5173/auth/callback`.
  4. Supabase → Authentication → Sign In / Providers → **Google** → paste the client ID and
     secret → enable.
- **Email + password for the public is not open**: it needs an email-sending service first.
  0014 refuses such sign-ups. Keep “Confirm email” OFF (section 1).
