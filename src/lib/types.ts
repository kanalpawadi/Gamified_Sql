// Shared types for the Supabase-backed layer.
import type { Domain } from '../data/domains';

export type Role = 'student' | 'mam';

export interface Profile {
  id: string;
  role: Role;
  prn: string | null;
  full_name: string;
  class_section: string | null;
  is_approved?: boolean;
  // Added by migration 0014:
  joined_with?: string | null;        // 'prn' | 'google'; null = PRN account from before 0014
  lab_requested_at?: string | null;
  lab_declined_at?: string | null;
  created_at: string;
  last_active: string;
}

export type LabAccessStatus = 'approved' | 'waiting' | 'declined';

export interface StudentApprovalRecord {
  id: string;
  fullName: string;
  prn: string | null;
  classSection: string | null;
  isApproved: boolean;
  status: LabAccessStatus;
  joinedWith: 'PRN' | 'Google';
  createdAt: string;
  lastActive: string | null;
}


// A single question inside a lab experiment (stored in lab_experiments.questions jsonb).
export interface LabQuestion {
  id: string;            // stable id within the lab, e.g. "lq1"
  prompt: string;
  hint?: string;
  reference_sql: string; // the "correct" query
  // How the student's answer is graded:
  //  'output'    → run both queries, compare result rows (default; best for SELECT)
  //  'statement' → normalized text match against reference_sql (for DDL the engine
  //                can't execute, e.g. ALTER TABLE … MODIFY …)
  grading_mode?: 'output' | 'statement';
}

export interface LabExperiment {
  id: string;
  created_by: string;
  title: string;
  description: string;
  domain: Domain;
  schema_sql?: string;       // Custom DDL / schema SQL provided by teacher (optional)
  badge_name: string;
  target_sections: string[]; // empty => all sections
  questions: LabQuestion[];
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface LabSubmission {
  id: string;
  user_id: string;
  lab_id: string;
  question_id: string;
  passed: boolean;
  submitted_sql: string | null;
  created_at: string;
}

export interface BadgeRow {
  id: string;
  user_id: string;
  name: string;
  source: string;
  lab_id: string | null;
  awarded_at: string;
}

export type CertType = 'basic_sql' | 'intermediate_sql' | 'advanced_sql' | 'lab_completion';

export interface CertificateRow {
  id: string;
  user_id: string;
  cert_type: CertType;
  title: string;
  lab_id: string | null;
  issued_at: string;
}

export interface QuestionAttemptRow {
  id: number;
  user_id: string;
  question_id: string;
  category: string | null;
  domain: string | null;
  difficulty: string | null;
  tags: string[];
  passed: boolean;
  error_class: string | null;
  attempt_sql: string | null;
  created_at: string;
}

// ── Internal tests (Mam-authored, AI-graded, Mam-reviewed) ─────────────────

export interface InternalTestQuestion {
  id: string;
  prompt: string;
  marks: number;
  topic?: string;          // set for questions picked from a topic bundle
}

// One question in a random test's topic bundle (Mam-only).
export interface PoolQuestion {
  id: string;
  topic: string;
  prompt: string;
}

// 'fixed'  → every student answers internal_tests.questions
// 'random' → each student gets their own set picked from the bundle at start
// 'chit'   → (external tests) each student gets one of Mam's chits, rotated
export type InternalTestMode = 'fixed' | 'random' | 'chit';

// 'internal' → Internal Tests tab; 'external' → External Tests tab (chits)
export type InternalTestCategory = 'internal' | 'external';

// One chit of an external test (Mam-only): a problem + its fixed questions.
export interface TestChit {
  id: string;
  title: string;
  statement: string;
  questions: InternalTestQuestion[];
}

// The chit copied onto a student's attempt (questions live in attempt.questions).
export interface AttemptChit {
  id: string;
  title: string;
  statement: string;
}

export interface InternalTest {
  id: string;
  created_by: string | null;
  title: string;
  description: string;
  schema_sql: string;
  questions: InternalTestQuestion[];   // empty for random tests
  target_sections: string[];
  duration_minutes: number | null;
  published: boolean;
  results_released: boolean;
  mode: InternalTestMode;
  category?: InternalTestCategory;    // missing before migration 0012 → 'internal'
  question_count: number | null;      // random: questions per student
  marks_per_question: number | null;  // random: marks for each question
  created_at: string;
  updated_at: string;
}

export interface InternalTestAttempt {
  id: string;
  test_id: string;
  user_id: string;
  attempt_no: number;
  answers: Record<string, string>;
  questions: InternalTestQuestion[] | null; // this student's set (random / chit tests)
  chit?: AttemptChit | null;                // the chit this student got (chit tests)
  started_at: string;
  deadline_at: string | null;
  submitted_at: string | null;
  auto_submitted: boolean;
}

export interface InternalTestQuestionMark {
  marks: number;
  max: number;
  feedback: string;
}

export interface InternalTestGrade {
  attempt_id: string;
  ai_marks: Record<string, InternalTestQuestionMark> | null;
  ai_model: string | null;
  ai_graded_at: string | null;
  final_marks: Record<string, number>;
  score: number;
  max_score: number;
  percent: number;
  reviewed_at: string | null;
  reviewed_by: string | null;
}
