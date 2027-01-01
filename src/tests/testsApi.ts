import { supabase } from '../lib/supabaseClient';
import type {
  InternalTest, InternalTestAttempt, InternalTestCategory, InternalTestGrade, InternalTestMode,
  InternalTestQuestion, PoolQuestion, Profile, TestChit,
} from '../lib/types';
import { labAssignedToSection } from '../labs/labsApi';

// ── Shared helpers ─────────────────────────────────────────────────────────

function sumMarks(questions: InternalTestQuestion[]): number {
  return questions.reduce((n, q) => n + (Number(q.marks) || 0), 0);
}

/** Which tab a test belongs to (tests made before migration 0012 are internal). */
export function categoryOf(test: InternalTest): InternalTestCategory {
  return test.category === 'external' ? 'external' : 'internal';
}

/** Questions per student (chit tests: depends on the chit — returns 0). */
export function testQuestionCount(test: InternalTest): number {
  if (test.mode === 'chit') return 0;
  return test.mode === 'random' ? test.question_count ?? 0 : test.questions.length;
}

/** Total marks a student can score (chit tests: depends on the chit — returns 0). */
export function testMaxScore(test: InternalTest): number {
  if (test.mode === 'chit') return 0;
  return test.mode === 'random'
    ? (test.question_count ?? 0) * (Number(test.marks_per_question) || 0)
    : sumMarks(test.questions);
}

/** Short "10 Qs · 50 marks" style label for cards / headers. */
export function testSizeLabel(test: InternalTest): string {
  if (test.mode === 'chit') return 'One chit per student';
  return `${testQuestionCount(test)} Qs${test.mode === 'random' ? ' per student' : ''} · ${testMaxScore(test)} marks`;
}

/** The questions this attempt answers: the student's own set for random tests. */
export function questionsOf(test: InternalTest, attempt: InternalTestAttempt | null | undefined): InternalTestQuestion[] {
  return attempt?.questions ?? test.questions;
}

/** Score + percentage (2 dp) from per-question marks, clamped to each max. */
export function computeScore(questions: InternalTestQuestion[], marks: Record<string, number>) {
  const max = sumMarks(questions);
  const score = questions.reduce((n, q) => {
    const m = Number(marks[q.id]) || 0;
    return n + Math.min(Math.max(m, 0), Number(q.marks) || 0);
  }, 0);
  const percent = max > 0 ? Math.round((score / max) * 10000) / 100 : 0;
  return { score, max, percent };
}

/** An attempt is closed if submitted, or its time limit (+90s grace) has run out. */
export function isAttemptClosed(a: InternalTestAttempt, now = Date.now()): boolean {
  if (a.submitted_at) return true;
  return a.deadline_at != null && now > new Date(a.deadline_at).getTime() + 90_000;
}

// ── Student-facing ─────────────────────────────────────────────────────────

export async function listStudentTests(
  section: string | null, isApproved: boolean, category: InternalTestCategory = 'internal',
): Promise<InternalTest[]> {
  if (!isApproved) return [];
  const { data, error } = await supabase
    .from('internal_tests')
    .select('*')
    .eq('published', true)
    .order('created_at', { ascending: false });
  if (error) { console.error('listStudentTests:', error.message); return []; }
  return (data as InternalTest[])
    .filter((t) => categoryOf(t) === category)
    .filter((t) => labAssignedToSection(t.target_sections, section));
}

export async function getMyTestState(userId: string): Promise<{
  attempts: InternalTestAttempt[];
  extra: Record<string, number>;
  grades: Record<string, InternalTestGrade>;
}> {
  const [att, ext] = await Promise.all([
    supabase.from('internal_test_attempts').select('*').eq('user_id', userId).order('attempt_no'),
    supabase.from('internal_test_extra_attempts').select('test_id, extra').eq('user_id', userId),
  ]);
  if (att.error) console.error('getMyTestState attempts:', att.error.message);
  if (ext.error) console.error('getMyTestState extra:', ext.error.message);
  const attempts = (att.data ?? []) as InternalTestAttempt[];

  // RLS only returns grades Mam has reviewed AND released.
  const grades: Record<string, InternalTestGrade> = {};
  if (attempts.length) {
    const { data, error } = await supabase
      .from('internal_test_grades')
      .select('*')
      .in('attempt_id', attempts.map((a) => a.id));
    if (error) console.error('getMyTestState grades:', error.message);
    for (const g of (data ?? []) as InternalTestGrade[]) grades[g.attempt_id] = g;
  }

  const extra: Record<string, number> = {};
  for (const r of ext.data ?? []) extra[r.test_id] = r.extra;
  return { attempts, extra, grades };
}

// Lab PCs with a slow clock never renew the login on their own: the client
// thinks the token is still fresh while the server says "JWT expired". On that
// error, force a renewal (ignores the PC clock) and try once more.
const isExpiredJwt = (e: { message?: string; code?: string } | null) =>
  !!e && (/jwt expired|invalid jwt|token.*expired/i.test(e.message ?? '') || e.code === 'PGRST301' || e.code === 'PGRST303');

async function rpcWithRenew(fn: string, args: Record<string, unknown>) {
  let res = await supabase.rpc(fn, args);
  if (isExpiredJwt(res.error)) {
    const { error: refreshErr } = await supabase.auth.refreshSession();
    if (!refreshErr) res = await supabase.rpc(fn, args);
  }
  return res;
}

export async function startTest(testId: string): Promise<{ attempt?: InternalTestAttempt; serverNow?: string; error?: string }> {
  const { data, error } = await rpcWithRenew('start_internal_test', { p_test_id: testId });
  if (error) return { error: error.message };
  return { attempt: data.attempt as InternalTestAttempt, serverNow: data.server_now as string };
}

export async function saveTestAnswers(
  attemptId: string, answers: Record<string, string>, submit: boolean,
): Promise<{ status?: 'saved' | 'submitted' | 'expired' | 'already_submitted'; error?: string }> {
  const { data, error } = await rpcWithRenew('save_internal_test_answers', {
    p_attempt_id: attemptId, p_answers: answers, p_submit: submit,
  });
  if (error) return { error: error.message };
  return { status: data.status };
}

// ── Mam-facing ─────────────────────────────────────────────────────────────

export interface TestDraft {
  title: string;
  description: string;
  schema_sql: string;
  questions: InternalTestQuestion[];
  target_sections: string[];
  duration_minutes: number | null;
  published: boolean;
  mode: InternalTestMode;
  question_count: number | null;
  marks_per_question: number | null;
  category?: InternalTestCategory;   // only sent for external tests (column added in 0012)
}

export async function getTestChits(testId: string): Promise<TestChit[]> {
  const { data, error } = await supabase
    .from('internal_test_chits')
    .select('chits')
    .eq('test_id', testId)
    .maybeSingle();
  if (error) console.error('getTestChits:', error.message);
  return (data?.chits as TestChit[]) ?? [];
}

export async function getTestPool(testId: string): Promise<PoolQuestion[]> {
  const { data, error } = await supabase
    .from('internal_test_pools')
    .select('questions')
    .eq('test_id', testId)
    .maybeSingle();
  if (error) console.error('getTestPool:', error.message);
  return (data?.questions as PoolQuestion[]) ?? [];
}

// ── Topic bundle parsing + sample sets ─────────────────────────────────────

const TOPIC_LINE = /^\s*(?:#{1,6}\s*(.+?)|(?:topic|unit|chapter)\s*\d*\s*[:\-–—.)]\s*(.+?))\s*:?\s*$/i;
const NUMBERED_LINE = /^\s*(?:q\s*)?(?:\d{1,3}|[a-z])\s*[.):\]]\s+/i;
const BULLET_LINE = /^\s*[-*•●▪]\s+/;

/**
 * Parses Mam's pasted bundle:
 *   Topic: Primary Key            (also "# Primary Key", "Unit 2: Joins")
 *   1. Create table student …     (numbered/bulleted, may wrap onto more lines)
 *   2. Add a primary key …
 * Within a topic that uses numbers/bullets, un-numbered lines continue the
 * previous question; otherwise every non-empty line is its own question.
 * Questions before any topic heading go under "General".
 */
export function parseQuestionBundle(text: string): PoolQuestion[] {
  const blocks: { topic: string; lines: string[] }[] = [];
  let cur = { topic: 'General', lines: [] as string[] };
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(TOPIC_LINE);
    if (m) {
      if (cur.lines.some((l) => l.trim())) blocks.push(cur);
      cur = { topic: (m[1] ?? m[2]).trim(), lines: [] };
    } else {
      cur.lines.push(line);
    }
  }
  if (cur.lines.some((l) => l.trim())) blocks.push(cur);

  const out: PoolQuestion[] = [];
  const seen = new Set<string>();
  const push = (topic: string, prompt: string) => {
    const p = prompt.replace(/\s+/g, ' ').trim();
    const key = `${topic.toLowerCase()}|${p.toLowerCase()}`;
    if (p.length < 3 || seen.has(key)) return;
    seen.add(key);
    out.push({ id: crypto.randomUUID(), topic, prompt: p });
  };

  for (const b of blocks) {
    const numbered = b.lines.some((l) => NUMBERED_LINE.test(l) || BULLET_LINE.test(l));
    if (!numbered) {
      for (const l of b.lines) if (l.trim()) push(b.topic, l);
      continue;
    }
    let q: string | null = null;
    for (const l of b.lines) {
      if (NUMBERED_LINE.test(l) || BULLET_LINE.test(l)) {
        if (q) push(b.topic, q);
        q = l.replace(NUMBERED_LINE, '').replace(BULLET_LINE, '');
      } else if (l.trim()) {
        q = q ? `${q} ${l.trim()}` : l;
      }
    }
    if (q) push(b.topic, q);
  }
  return out;
}

/** Topics in first-seen order with their questions. */
export function groupByTopic(pool: PoolQuestion[]): { topic: string; questions: PoolQuestion[] }[] {
  const map = new Map<string, PoolQuestion[]>();
  for (const q of pool) map.set(q.topic, [...(map.get(q.topic) ?? []), q]);
  return [...map.entries()].map(([topic, questions]) => ({ topic, questions }));
}

/**
 * Same rule the server uses when a student starts (for Mam's preview):
 * one random question from each topic (topics in random order), then a
 * second round, … until `count` questions are picked.
 */
export function pickSampleSet(pool: PoolQuestion[], count: number): PoolQuestion[] {
  const shuffle = <T,>(a: T[]) => {
    const r = [...a];
    for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
  };
  const topics = shuffle(groupByTopic(pool)).map((g) => shuffle(g.questions));
  const picked: PoolQuestion[] = [];
  for (let round = 0; picked.length < count; round++) {
    const layer = topics.filter((t) => t.length > round).map((t) => t[round]);
    if (layer.length === 0) break;
    picked.push(...layer.slice(0, count - picked.length));
  }
  return picked;
}

export async function listAllTests(category: InternalTestCategory = 'internal'): Promise<InternalTest[]> {
  const { data, error } = await supabase
    .from('internal_tests')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) { console.error('listAllTests:', error.message); return []; }
  return (data as InternalTest[]).filter((t) => categoryOf(t) === category);
}

export async function getTestKey(testId: string): Promise<Record<string, string>> {
  const { data, error } = await supabase
    .from('internal_test_keys')
    .select('answers')
    .eq('test_id', testId)
    .maybeSingle();
  if (error) console.error('getTestKey:', error.message);
  return (data?.answers as Record<string, string>) ?? {};
}

export async function saveTest(
  draft: TestDraft, answers: Record<string, string>, existingId?: string, pool?: PoolQuestion[],
  chits?: TestChit[],
): Promise<{ id?: string; error?: string }> {
  let id = existingId;
  if (id) {
    const { error } = await supabase
      .from('internal_tests')
      .update({ ...draft, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return { error: error.message };
  } else {
    const { data, error } = await supabase.from('internal_tests').insert(draft).select('id').single();
    if (error) return { error: error.message };
    id = data.id as string;
  }
  if (draft.mode === 'random') {
    const { error: poolErr } = await supabase
      .from('internal_test_pools')
      .upsert({ test_id: id, questions: pool ?? [] }, { onConflict: 'test_id' });
    if (poolErr) return { error: `Test saved but question bundle failed: ${poolErr.message}` };
    return { id };
  }
  if (draft.mode === 'chit') {
    const { error: chitErr } = await supabase
      .from('internal_test_chits')
      .upsert({ test_id: id, chits: chits ?? [] }, { onConflict: 'test_id' });
    if (chitErr) return { error: `Test saved but chits failed: ${chitErr.message}` };
  }
  const { error: keyErr } = await supabase
    .from('internal_test_keys')
    .upsert({ test_id: id, answers }, { onConflict: 'test_id' });
  if (keyErr) return { error: `Test saved but answer key failed: ${keyErr.message}` };
  return { id };
}

export async function updateTestFlags(
  id: string, patch: Partial<Pick<InternalTest, 'published' | 'results_released'>>,
): Promise<{ error?: string }> {
  const { error } = await supabase
    .from('internal_tests')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id);
  return error ? { error: error.message } : {};
}

export async function deleteTest(id: string): Promise<{ error?: string }> {
  const { error } = await supabase.from('internal_tests').delete().eq('id', id);
  return error ? { error: error.message } : {};
}

export interface TestResultRow {
  student: Pick<Profile, 'id' | 'full_name' | 'prn' | 'class_section'>;
  attempts: InternalTestAttempt[];   // ascending by attempt_no
  latest: InternalTestAttempt | null;
  grade: InternalTestGrade | null;   // grade of the latest attempt
  extra: number;
}

/** Every approved student assigned to the test, with their attempts + grades. */
export async function getTestResults(test: InternalTest): Promise<TestResultRow[]> {
  const [profiles, attempts, extras] = await Promise.all([
    supabase.from('profiles').select('id, full_name, prn, class_section, is_approved').eq('role', 'student').or('prn.not.is.null,is_approved.eq.true'),
    supabase.from('internal_test_attempts').select('*').eq('test_id', test.id).order('attempt_no'),
    supabase.from('internal_test_extra_attempts').select('user_id, extra').eq('test_id', test.id),
  ]);
  if (profiles.error) console.error('getTestResults profiles:', profiles.error.message);
  if (attempts.error) console.error('getTestResults attempts:', attempts.error.message);

  const atts = (attempts.data ?? []) as InternalTestAttempt[];
  const grades: Record<string, InternalTestGrade> = {};
  if (atts.length) {
    const { data, error } = await supabase
      .from('internal_test_grades').select('*').in('attempt_id', atts.map((a) => a.id));
    if (error) console.error('getTestResults grades:', error.message);
    for (const g of (data ?? []) as InternalTestGrade[]) grades[g.attempt_id] = g;
  }
  const extraBy: Record<string, number> = {};
  for (const r of extras.data ?? []) extraBy[r.user_id] = r.extra;

  const byUser = new Map<string, InternalTestAttempt[]>();
  for (const a of atts) byUser.set(a.user_id, [...(byUser.get(a.user_id) ?? []), a]);

  return (profiles.data ?? [])
    .filter((p) => byUser.has(p.id)
      || (p.is_approved && labAssignedToSection(test.target_sections, p.class_section)))
    .map((p) => {
      const list = byUser.get(p.id) ?? [];
      const latest = list[list.length - 1] ?? null;
      return {
        student: p,
        attempts: list,
        latest,
        grade: latest ? grades[latest.id] ?? null : null,
        extra: extraBy[p.id] ?? 0,
      };
    })
    .sort((a, b) => (a.student.prn ?? a.student.full_name).localeCompare(b.student.prn ?? b.student.full_name));
}

export async function grantExtraAttempt(testId: string, userId: string): Promise<{ error?: string }> {
  const { error } = await supabase.rpc('grant_internal_test_attempt', { p_test_id: testId, p_user_id: userId });
  return error ? { error: error.message } : {};
}

export async function forceSubmitAttempt(attemptId: string): Promise<{ error?: string }> {
  const { error } = await supabase.rpc('force_submit_internal_test_attempt', { p_attempt_id: attemptId });
  return error ? { error: error.message } : {};
}

/**
 * Asks the server function to grade one attempt with the AI. Groq's key lives
 * only on the server; we send the Mam's session token so the function reads
 * and writes with Mam's own permissions (RLS still applies).
 */
export async function gradeAttemptWithAI(attemptId: string): Promise<{
  grade?: InternalTestGrade; error?: string; retryAfterMs?: number;
}> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { error: 'Not signed in' };
  try {
    const res = await fetch('/api/grade-internal-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ attemptId }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 429) {
      return { error: body.error ?? 'AI rate limit reached', retryAfterMs: (Number(body.retryAfter) || 20) * 1000 };
    }
    if (!res.ok) return { error: body.error ?? `Grading failed (HTTP ${res.status})` };
    return { grade: body.grade as InternalTestGrade };
  } catch (e) {
    return { error: `Could not reach the grading service: ${(e as Error).message}` };
  }
}

/** Mam approves (optionally adjusted) marks for an attempt. */
export async function saveReview(
  questions: InternalTestQuestion[], attemptId: string, finalMarks: Record<string, number>, reviewerId: string,
): Promise<{ grade?: InternalTestGrade; error?: string }> {
  const { score, max, percent } = computeScore(questions, finalMarks);
  const { data, error } = await supabase
    .from('internal_test_grades')
    .upsert({
      attempt_id: attemptId,
      final_marks: finalMarks,
      score, max_score: max, percent,
      reviewed_at: new Date().toISOString(),
      reviewed_by: reviewerId,
    }, { onConflict: 'attempt_id' })
    .select()
    .single();
  if (error) return { error: error.message };
  return { grade: data as InternalTestGrade };
}

export function exportTestResultsCSV(test: InternalTest, rows: TestResultRow[]) {
  // Per-question columns by position (random tests give each student a different set).
  const n = Math.max(testQuestionCount(test), ...rows.map((r) => questionsOf(test, r.latest).length));
  const qHeaders = Array.from({ length: n }, (_, i) => `Q${i + 1}`);
  const chitCol = test.mode === 'chit' ? ['Chit'] : [];
  const headers = ['Student Name', 'PRN', 'Section', ...chitCol, 'Status', 'Attempts', ...qHeaders,
    test.mode === 'chit' ? 'Score' : `Score (/${testMaxScore(test)})`, 'Max', 'Percentage', 'Reviewed'];
  const lines = rows.map((r) => {
    const g = r.grade;
    const status = !r.latest ? 'Not attempted' : !isAttemptClosed(r.latest) ? 'In progress' : 'Submitted';
    return [
      r.student.full_name, r.student.prn ?? '', r.student.class_section ?? '',
      ...(test.mode === 'chit' ? [r.latest?.chit?.title ?? ''] : []),
      status, String(r.attempts.length),
      ...Array.from({ length: n }, (_, i) => {
        const q = questionsOf(test, r.latest)[i];
        return q && g && g.final_marks[q.id] != null ? `${g.final_marks[q.id]}/${q.marks}` : '';
      }),
      g ? String(g.score) : '', g ? String(g.max_score) : '', g ? `${g.percent}%` : '', g?.reviewed_at ? 'Yes' : 'No',
    ];
  });
  const csv = [headers, ...lines]
    .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SQLQuest_${test.title.replace(/[^\w-]+/g, '_')}_Results.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Chit parsing (External Tests) ──────────────────────────────────────────

/** A chit while Mam edits it: questions carry the model answer (saved to the key). */
export interface ChitDraft {
  id: string;
  title: string;
  statement: string;
  questions: { id: string; prompt: string; marks: number; reference: string }[];
}

const CHIT_HEAD = /^\s*(?:#{1,6}\s*)?\**\s*(?:chit|cheat|slip|set|question|problem|exercise|experiment)\s*(?:no\.?|number)?(?:\s+|\s*[-:.#]\s*|(?=\d))(\d{1,3}|[a-z])\b\s*[:.)\-–—]*\s*(.*?)\**\s*$/i;
const TASK_LINE = /^\s*(?:\(\s*(?:\d{1,2}|[a-z]|[ivx]{1,4})\s*\)|(?:q\s*)?(?:\d{1,2}|[a-z]|[ivx]{1,4})\s*[.):\]])\s+/i;
const TASK_BULLET = /^\s*[-*•●▪]\s+/;
const ANSWER_LINE = /^\s*(?:answer|ans|solution|model\s+answer|correct\s+(?:query|answer))\s*[:\-–]\s*(.*)$/i;
const TASKS_HEADING = /^\s*(?:questions?|tasks?|queries|perform\s+the\s+following.*|answer\s+the\s+following.*)\s*:?\s*$/i;
const MARKS_TAIL = /\s*[[(]\s*(\d+(?:\.\d+)?)\s*(?:m|mks?|marks?)?\s*[\])]\s*$/i;

/**
 * Parses Mam's pasted chits:
 *   Chit 1: Library            (also "Question 3", "Slip 2", "Set A")
 *   <problem statement / schema description lines…>
 *   1. Create the tables …  [5]   (numbered, lettered or bulleted; "[5]" = marks)
 *   Answer: CREATE TABLE …        (optional model answer, may span lines)
 *   2. List all books …
 * Text before the first numbered line is the chit's problem statement.
 */
export function parseChits(text: string, defaultMarks: number): ChitDraft[] {
  const chits: ChitDraft[] = [];
  let chit: ChitDraft | null = null;
  let mode: 'statement' | 'task' | 'answer' = 'statement';
  const statement: string[] = [];

  const finishStatement = () => {
    if (chit && statement.length) chit.statement = statement.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    statement.length = 0;
  };
  const startChit = (title: string) => {
    finishStatement();
    chit = { id: crypto.randomUUID(), title: title.trim(), statement: '', questions: [] };
    chits.push(chit);
    mode = 'statement';
  };

  for (const line of text.split(/\r?\n/)) {
    const head = line.match(CHIT_HEAD);
    if (head && !(mode === 'answer' && /^\s*(select|insert|update|delete|create)/i.test(line))) {
      startChit(head[2] ? head[2] : `Chit ${head[1].toUpperCase()}`);
      if (!head[2]) chit!.title = `Chit ${head[1].toUpperCase()}`;
      continue;
    }
    if (!chit) {
      if (!line.trim()) continue;
      startChit(`Chit ${chits.length + 1}`);
    }
    const c = chit!;
    const ans = line.match(ANSWER_LINE);
    if (ans && c.questions.length) {
      mode = 'answer';
      const q = c.questions[c.questions.length - 1];
      q.reference = [q.reference, ans[1]].filter(Boolean).join('\n');
      continue;
    }
    const isTask = TASK_LINE.test(line) || (mode === 'task' && TASK_BULLET.test(line));
    if (isTask) {
      if (mode === 'statement') finishStatement();
      let prompt = line.replace(TASK_LINE, '').replace(TASK_BULLET, '').trim();
      let marks = defaultMarks;
      const m = prompt.match(MARKS_TAIL);
      if (m) { marks = Number(m[1]); prompt = prompt.replace(MARKS_TAIL, '').trim(); }
      c.questions.push({ id: crypto.randomUUID(), prompt, marks, reference: '' });
      mode = 'task';
      continue;
    }
    if (mode === 'statement') {
      if (TASKS_HEADING.test(line)) { finishStatement(); mode = 'task'; continue; }
      statement.push(line);
    } else if (mode === 'task') {
      if (!line.trim() || TASKS_HEADING.test(line)) continue;
      const q = c.questions[c.questions.length - 1];
      if (!q) { statement.push(line); continue; }
      let extra = line.trim();
      const m = extra.match(MARKS_TAIL);
      if (m) { q.marks = Number(m[1]); extra = extra.replace(MARKS_TAIL, '').trim(); }
      q.prompt = `${q.prompt} ${extra}`.trim();
    } else {
      const q = c.questions[c.questions.length - 1];
      q.reference = q.reference ? `${q.reference}\n${line}` : line;
    }
  }
  finishStatement();
  for (const c of chits) for (const q of c.questions) q.reference = q.reference.trim();
  // Text before the first chit (e.g. the exam's title line) has no questions — drop it.
  return chits.filter((c) => c.questions.length > 0);
}

export function chitTotal(c: { questions: { marks: number }[] }): number {
  return c.questions.reduce((n, q) => n + (Number(q.marks) || 0), 0);
}
