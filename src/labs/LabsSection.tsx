import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gradeQuery } from '../engine/sqlEngine';
import type { GradingResult, QueryResult } from '../engine/sqlEngine';
import { domainSchemas } from '../data/domains';
import type { LabExperiment, LabQuestion } from '../lib/types';
import { SqlEditor } from '../components/SqlEditor';
import { ResultsGrid } from '../components/ResultsGrid';
import { SchemaBlock } from '../components/SchemaBlock';
import { CopyGuard } from '../components/CopyGuard';
import { LeetCodeSchemaView } from '../components/LeetCodeSchemaView';
import { LeetCodeResultsView } from '../components/LeetCodeResultsView';
import {
  listStudentLabs, getMyLabSubmissions, getMyPassedByLab, recordLabSubmission, awardLabCompletion,
  normalizeSqlForMatch,
} from './labsApi';
import { useAuth } from '../auth/AuthContext';
import { InternalTestsSection } from '../tests/InternalTestsSection';

const STARTER = '-- Write your SQL query here\n-- Ctrl/Cmd + Enter to execute\n\n';

export function LabsSection({
  section,
  isApproved = true,
  onCompletion,
}: {
  section: string | null;
  isApproved?: boolean;
  onCompletion?: () => void; // parent refreshes badges/certs after a lab completes
}) {
  const [labs, setLabs] = useState<LabExperiment[] | null>(null);
  const [active, setActive] = useState<LabExperiment | null>(null);
  const [passedByLab, setPassedByLab] = useState<Record<string, Set<string>>>({});
  const [view, setView] = useState<LabsView>('labs');
  const [testFocused, setTestFocused] = useState(false);
  const { profile } = useAuth();

  const refreshLabs = useCallback(async () => {
    if (!isApproved) {
      setLabs([]);
      return;
    }
    const list = await listStudentLabs(section, isApproved);
    setLabs(list);
    // Passed-state for every lab in a single request, so the list can show progress.
    setPassedByLab(await getMyPassedByLab(list.map((lab) => lab.id)));
  }, [section, isApproved]);

  useEffect(() => { refreshLabs(); }, [refreshLabs]);

  if (!isApproved) {
    return (
      <div className="labs-wrap">
        <div className="ledger-card card pending-approval-card" style={{ padding: 32, textAlign: 'center', marginTop: 24 }}>
          <div style={{ fontSize: '2.8rem', marginBottom: 12 }}>🔒</div>
          <h3 style={{ margin: '0 0 8px 0', fontSize: '1.25rem', fontWeight: 600 }}>Lab Experiments Locked</h3>
          <p className="text-muted text-sm" style={{ maxWidth: 500, margin: '0 auto', lineHeight: 1.6 }}>
            Only <strong>accepted/approved students</strong> can access and attempt lab tests created by Mam.
          </p>
          <div style={{
            marginTop: 16,
            padding: '12px 16px',
            background: 'rgba(212, 175, 55, 0.1)',
            border: '1px solid rgba(212, 175, 55, 0.3)',
            borderRadius: 8,
            color: 'var(--ink, #f8fafc)',
            fontSize: '0.85rem',
            maxWidth: 520,
            margin: '16px auto 0 auto',
            lineHeight: 1.5,
          }}>
            💡 You can freely use the regular platform, solve practice questions, and use the SQL editor! Ask your teacher (Mam) to accept your student account from the Teacher Dashboard to unlock Lab Experiments.
          </div>
        </div>
      </div>
    );
  }

  if ((view === 'tests' || view === 'external') && profile) {
    return (
      <div className="labs-wrap">
        {!testFocused && <LabsViewTabs view={view} onChange={setView} />}
        <InternalTestsSection
          key={view}
          category={view === 'external' ? 'external' : 'internal'}
          userId={profile.id}
          section={section}
          isApproved={isApproved}
          onFocusChange={setTestFocused}
        />
      </div>
    );
  }

  if (active) {
    return (
      <LabSolver
        lab={active}
        initialPassed={passedByLab[active.id] ?? new Set()}
        onBack={() => { setActive(null); refreshLabs(); }}
        onCompletion={onCompletion}
      />
    );
  }

  return (
    <div className="labs-wrap">
      <LabsViewTabs view={view} onChange={setView} />
      <div className="labs-head">
        <div className="flex items-center justify-between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <h2>🧪 Lab Experiments</h2>
          <button className="btn btn-ghost btn-sm" onClick={() => { setLabs(null); refreshLabs(); }}>↻ Refresh</button>
        </div>
        <p className="text-muted">
          {section ? `Assigned to section ${section}` : 'Assigned labs'} — solve every challenge to earn the lab badge & certificate.
        </p>
      </div>

      {labs === null && <div className="loading-spinner" />}
      {labs && labs.length === 0 && (
        <div className="ledger-card card"><div className="card-body">
          <p className="text-muted">No labs assigned to you yet. Check back after your teacher publishes one.</p>
        </div></div>
      )}

      <div className="labs-grid">
        {labs?.map((lab) => {
          const passed = passedByLab[lab.id] ?? new Set();
          const total = lab.questions.length;
          const done = lab.questions.filter((q) => passed.has(q.id)).length;
          const complete = total > 0 && done === total;
          return (
            <button
              key={lab.id}
              className={`ledger-card card lab-card ${complete ? 'ledger-success' : ''}`}
              onClick={() => setActive(lab)}
            >
              <div className="card-body">
                <div className="lab-card-top">
                  <span className={`pill pill-${lab.domain === 'company_hr' ? 'basic' : lab.domain === 'retail' ? 'intermediate' : 'advanced'}`}>
                    {lab.domain.replace('_', ' ')}
                  </span>
                  {complete && <span className="lab-complete-tag">✓ Completed</span>}
                </div>
                <h3 className="lab-card-title">{lab.title}</h3>
                <p className="lab-card-desc">{lab.description}</p>
                <div className="lab-card-foot">
                  <span className="lab-progress-text">{done}/{total} solved</span>
                  <div className="lab-progress-track">
                    <div className="lab-progress-fill" style={{ width: total ? `${(done / total) * 100}%` : '0%' }} />
                  </div>
                  <span className="badge-chip" title="Badge on completion">🏅 {lab.badge_name}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type LabsView = 'labs' | 'tests' | 'external';

function LabsViewTabs({ view, onChange }: { view: LabsView; onChange: (v: LabsView) => void }) {
  return (
    <div className="itest-tabs" role="tablist">
      <button role="tab" aria-selected={view === 'labs'} className={`btn btn-sm ${view === 'labs' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onChange('labs')}>
        🧪 Lab Experiments
      </button>
      <button role="tab" aria-selected={view === 'tests'} className={`btn btn-sm ${view === 'tests' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onChange('tests')}>
        📝 Internal Tests
      </button>
      <button role="tab" aria-selected={view === 'external'} className={`btn btn-sm ${view === 'external' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onChange('external')}>
        🎫 External Tests
      </button>
    </div>
  );
}

// ── Solver ─────────────────────────────────────────────────────────────────

function LabSolver({
  lab, initialPassed, onBack, onCompletion,
}: {
  lab: LabExperiment;
  initialPassed: Set<string>;
  onBack: () => void;
  onCompletion?: () => void;
}) {
  const schema = lab.schema_sql ? { schemaSQL: lab.schema_sql, seedSQL: '' } : domainSchemas[lab.domain];
  const [qIndex, setQIndex] = useState(0);
  const [sqlByQ, setSqlByQ] = useState<Record<string, string>>({});
  const [passed, setPassed] = useState<Set<string>>(new Set(initialPassed));
  const [grading, setGrading] = useState<GradingResult | null>(null);
  const [runResult, setRunResult] = useState<QueryResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const awardedRef = useRef(false);
  const { profile } = useAuth();

  const q: LabQuestion | undefined = lab.questions[qIndex];
  const sql = sqlByQ[q?.id ?? ''] ?? STARTER;
  const setSql = (v: string) => setSqlByQ((m) => ({ ...m, [q!.id]: v }));
  const isStatement = (q?.grading_mode ?? 'output') === 'statement';

  useEffect(() => { setGrading(null); setRunResult(null); setShowHint(false); }, [qIndex]);

  const allDone = useMemo(
    () => lab.questions.length > 0 && lab.questions.every((x) => passed.has(x.id)),
    [lab.questions, passed]
  );

  const execute = useCallback(async () => {
    if (!q || !sql.trim() || isRunning) return;
    setIsRunning(true);
    try {
      // Statement-match mode: compare normalized text, don't execute (for DDL
      // the SQLite engine can't run, e.g. ALTER TABLE … MODIFY …).
      if ((q.grading_mode ?? 'output') === 'statement') {
        const ok = normalizeSqlForMatch(sql) === normalizeSqlForMatch(q.reference_sql);
        setGrading({ passed: ok });
        setRunResult(null);
        await recordLabSubmission({ labId: lab.id, questionId: q.id, passed: ok, sql });
        if (ok) setPassed((prev) => new Set(prev).add(q.id));
        return;
      }

      const requireOrder = q.reference_sql.toUpperCase().includes('ORDER BY');
      // Reuse the exact same engine + multiset-diff comparator as the main app.
      const grade = await gradeQuery(schema.schemaSQL, schema.seedSQL, sql, q.reference_sql, requireOrder);
      setGrading(grade);
      setRunResult(grade.learnerResult || null);

      if (grade.passed) {
        await recordLabSubmission({ labId: lab.id, questionId: q.id, passed: true, sql });
        setPassed((prev) => {
          const next = new Set(prev);
          next.add(q.id);
          return next;
        });
      } else {
        await recordLabSubmission({ labId: lab.id, questionId: q.id, passed: false, sql });
      }
    } catch (e) {
      setGrading({ passed: false, errorMessage: (e as Error).message });
    } finally {
      setIsRunning(false);
    }
  }, [q, sql, isRunning, schema, lab.id]);

  // Award badge + certificate once all questions are passed.
  useEffect(() => {
    if (allDone && !awardedRef.current) {
      awardedRef.current = true;
      awardLabCompletion(lab).then(() => {
        setJustCompleted(true);
        onCompletion?.();
      });
    }
  }, [allDone, lab, onCompletion]);

  // Read-only: builds a PDF from the submissions already stored for this lab.
  const downloadReport = useCallback(async () => {
    setDownloading(true);
    try {
      // PDF code is loaded only when needed (keeps jsPDF out of the main bundle).
      const [submissions, { generateLabReportPdf }] = await Promise.all([
        getMyLabSubmissions(lab.id),
        import('./generateLabReport'),
      ]);
      generateLabReportPdf({
        lab,
        submissions,
        studentName: profile?.full_name ?? 'Student',
        prn: profile?.prn,
        section: profile?.class_section,
      });
    } catch (e) {
      console.error('downloadReport:', (e as Error).message);
    } finally {
      setDownloading(false);
    }
  }, [lab, profile]);

  return (
    <div className="lab-solver">
      <div className="lab-solver-bar">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>← All labs</button>
        <strong className="lab-solver-title">{lab.title}</strong>
        <span className="badge-chip">🏅 {lab.badge_name}</span>
      </div>

      {justCompleted && (
        <div className="verdict-banner verdict-pass" role="status">
          <span className="verdict-icon" aria-hidden>🎉</span>
          <div className="verdict-body">
            <div className="verdict-title">Lab complete!</div>
            <div className="verdict-detail">Badge “{lab.badge_name}” awarded and your completion certificate is ready in the Certificates tab.</div>
          </div>
        </div>
      )}

      {allDone && (
        <div className="flex items-center justify-between" style={{ gap: 12, flexWrap: 'wrap', margin: '8px 0' }}>
          <span className="text-muted text-sm">All challenges solved — download a copy of your questions and answers.</span>
          <button className="btn btn-ghost btn-sm" onClick={downloadReport} disabled={downloading}>
            {downloading ? 'Preparing…' : '📄 Download lab report (PDF)'}
          </button>
        </div>
      )}

      <div className="lab-qnav">
        {lab.questions.map((lq, i) => (
          <button
            key={lq.id}
            className={`lab-qchip ${i === qIndex ? 'active' : ''} ${passed.has(lq.id) ? 'done' : ''}`}
            onClick={() => setQIndex(i)}
            aria-label={`Question ${i + 1}${passed.has(lq.id) ? ' (solved)' : ''}`}
          >
            {passed.has(lq.id) ? '✓' : i + 1}
          </button>
        ))}
      </div>

      {q && (
        <div className="lab-solver-grid">
          <div className="lab-solver-left">
            <CopyGuard className="ledger-card card">
              <div className="card-header"><span aria-hidden>📋</span> Challenge {qIndex + 1} of {lab.questions.length}</div>
              <div className="card-body">
                <p className="problem-statement">{q.prompt}</p>
                {q.hint && (
                  <div className="mt-12">
                    {showHint ? (
                      <div className="hint-revealed">{q.hint}</div>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => setShowHint(true)}>💡 Show hint</button>
                    )}
                  </div>
                )}
              </div>
            </CopyGuard>

            {/* Database Schema & Sample Data — LeetCode Table View on Left Side */}
            <CopyGuard className="ledger-card card">
              <div className="card-header"><span aria-hidden>🗄️</span> Schema — {lab.schema_sql ? 'Custom Schema' : lab.domain.replace('_', ' ')}</div>
              <div className="card-body" style={{ padding: '12px' }}>
                <LeetCodeSchemaView schemaSQL={schema.schemaSQL} seedSQL={schema.seedSQL} />
              </div>
            </CopyGuard>
          </div>

          <div className="lab-solver-right">
            <div className="ledger-card card" style={{ minHeight: 220 }}>
              <div className="card-header"><span aria-hidden>✏️</span> Your Query
                <span className="shortcut-hint">Ctrl/⌘ + Enter to run</span>
              </div>
              <SqlEditor value={sql} onChange={setSql} onExecute={execute} disableCopyPaste={true} />
            </div>

            <button className="btn-execute" onClick={execute} disabled={isRunning || !sql.trim()}>
              {isRunning ? 'Running…' : '▶ Run & Check'}
            </button>

            {grading && grading.passed && (
              <div className="verdict-banner verdict-pass" role="status">
                <span className="verdict-icon" aria-hidden>✅</span>
                <div className="verdict-body">
                  <div className="verdict-title">Correct!</div>
                  <div className="verdict-detail">
                    {isStatement ? 'Your statement matches the expected answer.' : 'Your result matches the reference output.'}
                  </div>
                </div>
              </div>
            )}
            {grading && !grading.passed && (
              <div className="verdict-banner verdict-fail" role="alert">
                <span className="verdict-icon" aria-hidden>{grading.errorMessage ? '⚠️' : '❌'}</span>
                <div className="verdict-body">
                  <div className="verdict-title">{grading.errorMessage ? 'SQL Error' : 'Not quite'}</div>
                  <div className="verdict-detail" style={grading.errorMessage ? { fontFamily: 'var(--font-code)', fontSize: '0.82rem' } : undefined}>
                    {grading.errorMessage
                      ? grading.errorMessage
                      : isStatement
                      ? 'Your statement doesn’t match the expected answer yet. Check keywords, spelling, and order.'
                      : 'Your result differs from the expected output. Compare the two grids below.'}
                  </div>
                  {grading.diff && (
                    <div className="diff-info mt-8">
                      <span className="diff-matched">✓ {grading.diff.matchingRows} matching</span>
                      {grading.diff.missingRows.length > 0 && <span className="diff-missing">✗ {grading.diff.missingRows.length} missing</span>}
                      {grading.diff.extraRows.length > 0 && <span className="diff-extra">+ {grading.diff.extraRows.length} extra</span>}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* LeetCode Test Result & Output View on Right Side */}
            <div className="ledger-card card" style={{ padding: '12px', marginTop: '12px' }}>
              <LeetCodeResultsView
                runResult={runResult}
                gradingResult={grading}
                isRunning={isRunning}
                onExecute={execute}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
