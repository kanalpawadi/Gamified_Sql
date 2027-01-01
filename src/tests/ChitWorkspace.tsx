// External Test workspace: the student's chit on the left, a Workbench-style
// editor on the right. One in-memory database lives for the whole session, so
// tables created in one tab can be queried in another. Nothing here grades —
// running is only for the student to check their work; the saved text is graded.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AttemptChit, InternalTestQuestion } from '../lib/types';
import { SqlEditor } from '../components/SqlEditor';
import { CopyGuard } from '../components/CopyGuard';
import { ResultsGrid } from '../components/ResultsGrid';
import { Workbench } from '../engine/workbench';
import type { StmtOutput, WorkbenchTable } from '../engine/workbench';
import { Icon } from '../components/Icon';

export const SETUP_KEY = '__setup';
export const SETUP_STARTER = '-- Create your tables and insert sample data here (no schema is given).\n-- Example:\n-- CREATE TABLE emp (emp_id INT PRIMARY KEY, name VARCHAR(50) NOT NULL);\n-- INSERT INTO emp VALUES (1, \'Asha\');\n\n';
const Q_STARTER = '-- Write your answer here (Ctrl/⌘ + Enter runs it)\n\n';

export function ChitWorkspace({
  chit, questions, answers, setAnswerFor, onSave, onSubmit, submitting = false,
}: {
  chit: AttemptChit | null | undefined;
  questions: InternalTestQuestion[];
  answers: Record<string, string>;
  setAnswerFor: (id: string, value: string) => void;
  onSave: () => void;
  /** Submits whatever is written — answers do not need to run or be correct. */
  onSubmit: () => void;
  submitting?: boolean;
}) {
  const [tab, setTab] = useState<string>(SETUP_KEY);
  const [output, setOutput] = useState<StmtOutput[] | null>(null);
  const [tables, setTables] = useState<WorkbenchTable[]>([]);
  const [openTable, setOpenTable] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const wbRef = useRef<Workbench | null>(null);
  const selectionRef = useRef<(() => string) | null>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const order = [SETUP_KEY, ...questions.map((q) => q.id)];

  // Replays setup + every answer in order, so a resumed test gets its tables back.
  const rebuild = useCallback(async (announce: boolean) => {
    const wb = wbRef.current;
    if (!wb) return;
    setRunning(true);
    await wb.reset();
    let errors = 0;
    let ran = 0;
    for (const id of order) {
      const text = answersRef.current[id] ?? '';
      if (!text.replace(/--[^\n]*/g, '').trim()) continue;
      const res = wb.run(text, { stopOnError: false });
      ran += res.length;
      errors += res.filter((r) => r.kind === 'error').length;
    }
    setTables(wb.tables());
    setRunning(false);
    if (announce) {
      setOutput(null);
      setNote(ran === 0
        ? 'Database reset — it is empty now.'
        : `Database rebuilt from all your answers: ${ran} statement(s) run${errors ? `, ${errors} with errors (run each tab to see them)` : ''}.`);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions]);

  useEffect(() => {
    let alive = true;
    Workbench.create().then((wb) => {
      if (!alive) { wb.close(); return; }
      wbRef.current = wb;
      rebuild(false);
    }).catch((e) => setNote(`Could not start the SQL engine: ${(e as Error).message}`));
    return () => { alive = false; wbRef.current?.close(); wbRef.current = null; };
  }, [rebuild]);

  const run = (selectionOnly: boolean) => {
    const wb = wbRef.current;
    if (!wb) return;
    const sel = selectionRef.current?.() ?? '';
    const text = selectionOnly && sel.trim() ? sel : answersRef.current[tab] ?? '';
    onSave();
    setNote(null);
    setOutput(wb.run(text));
    setTables(wb.tables());
  };

  const resetDb = async () => {
    if (!wbRef.current) return;
    if (!confirm('Empty the practice database? (Your typed answers are NOT deleted — only the tables in the database.)')) return;
    await wbRef.current.reset();
    setTables([]);
    setOutput(null);
    setNote('Database reset — it is empty now. Use “Rebuild from my answers” to recreate your tables.');
  };

  const idx = order.indexOf(tab);
  const q = questions.find((x) => x.id === tab) ?? null;
  const qNo = q ? questions.indexOf(q) + 1 : 0;
  const filled = (id: string) => (answers[id] ?? '').replace(/--[^\n]*/g, '').trim().length > 0;

  return (
    <div className="xt-grid">
      {/* Left: the chit */}
      <div className="xt-left">
        <CopyGuard className="ledger-card card">
          <div className="card-header">
            <span aria-hidden><Icon name="ticket" /></span> {chit?.title?.trim() || 'Your chit'}
          </div>
          <div className="card-body">
            {chit?.statement?.trim() && <p className="problem-statement xt-statement">{chit.statement}</p>}
            <ol className="xt-qlist">
              {questions.map((qq, i) => (
                <li key={qq.id} className={qq.id === tab ? 'active' : ''}>
                  <button type="button" onClick={() => { onSave(); setTab(qq.id); setOutput(null); setNote(null); }}>
                    <span className="xt-qno">Q{i + 1}</span>
                    <span className="xt-qtext">{qq.prompt}</span>
                    <span className="xt-qmarks">{qq.marks} m{filled(qq.id) ? <> · <Icon name="check" /></> : ''}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </CopyGuard>

        <div className="ledger-card card">
          <div className="card-header">
            <span aria-hidden><Icon name="database" /></span> Your database
            <span className="shortcut-hint">{tables.length} table{tables.length === 1 ? '' : 's'}</span>
          </div>
          <div className="card-body xt-tables">
            {tables.length === 0 ? (
              <p className="text-sm text-muted" style={{ margin: 0 }}>
                No tables yet. No schema is given — write <code>CREATE TABLE</code> in the “Tables &amp; data” tab (or in a question that asks for it) and press Run.
              </p>
            ) : tables.map((t) => (
              <div key={t.name} className="xt-table">
                <button type="button" className="xt-table-head" onClick={() => setOpenTable(openTable === t.name ? null : t.name)}>
                  <span>{openTable === t.name ? '▾' : '▸'} {t.kind === 'view' ? <Icon name="eye" /> : <Icon name="table" />} {t.name}</span>
                  <span className="text-xs text-muted">{t.rowCount} row{t.rowCount === 1 ? '' : 's'}</span>
                </button>
                {openTable === t.name && (
                  <ul className="xt-cols">
                    {t.columns.map((c) => (
                      <li key={c.name}>
                        <span className="mono">{c.name}</span>
                        <span className="text-xs text-muted">{c.type || '—'}</span>
                        {c.pk && <span className="xt-badge">PK</span>}
                        {c.fk && <span className="xt-badge xt-badge-fk" title={`References ${c.fk}`}>FK → {c.fk}</span>}
                        {c.notNull && !c.pk && <span className="xt-badge xt-badge-nn">NOT NULL</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: editor + output */}
      <div className="xt-right">
        <div className="xt-tabs" role="tablist">
          {order.map((id, i) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={`xt-tab ${tab === id ? 'active' : ''} ${filled(id) ? 'done' : ''}`}
              onClick={() => { onSave(); setTab(id); setOutput(null); setNote(null); }}
            >
              {i === 0 ? <><Icon name="tools" />{' Tables & data'}</> : `Q${i}`}
            </button>
          ))}
        </div>

        <div className="ledger-card card" style={{ minHeight: 260 }}>
          <div className="card-header">
            <span aria-hidden><Icon name="edit" /></span> {q ? `Q${qNo} · ${q.marks} mark${q.marks === 1 ? '' : 's'}` : 'Tables & data (setup)'}
            <span className="shortcut-hint">Ctrl/⌘ + Enter = run</span>
          </div>
          {q && <CopyGuard className="xt-qbanner"><p className="problem-statement" style={{ margin: 0 }}>{q.prompt}</p></CopyGuard>}
          <SqlEditor
            key={tab}
            value={answers[tab] ?? (tab === SETUP_KEY ? SETUP_STARTER : Q_STARTER)}
            onChange={(v) => setAnswerFor(tab, v)}
            onExecute={() => run(true)}
            disableCopyPaste={true}
            selectionRef={selectionRef}
          />
          <div className="xt-toolbar">
            <button className="btn btn-primary btn-sm" onClick={() => run(true)} disabled={running} title="Runs the selected text, or the whole tab if nothing is selected">
              <Icon name="play" /> Run
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => rebuild(true)} disabled={running} title="Empty the database and re-run the setup tab and every answer in order">
              <Icon name="refresh" /> Rebuild from my answers
            </button>
            <button className="btn btn-ghost btn-sm" onClick={onSave} title="Save this answer now (answers also save on their own when you change question)"><Icon name="save" /> Save answer</button>
            <button className="btn btn-ghost btn-sm" onClick={resetDb} disabled={running}><Icon name="trash" /> Reset database</button>
            <span className="text-xs text-muted" style={{ marginLeft: 'auto' }}>
              Running is only for checking — your saved code is what gets marked.
            </span>
          </div>
        </div>

        <div className="ledger-card card">
          <div className="card-header"><span aria-hidden><Icon name="upload" /></span> Output</div>
          <div className="card-body xt-output" aria-live="polite">
            {note && <p className="text-sm" style={{ margin: 0 }}>{note}</p>}
            {!note && !output && <p className="text-sm text-muted" style={{ margin: 0 }}>Press <Icon name="play" /> Run to execute this tab. Select some lines to run only those.</p>}
            {output && output.length === 0 && <p className="text-sm text-muted" style={{ margin: 0 }}>Nothing to run — the editor has only comments.</p>}
            {output?.map((o) => (
              <div key={o.index} className={`xt-out xt-out-${o.kind}`}>
                <div className="xt-out-head">
                  <span className="xt-out-icon" aria-hidden>{o.kind === 'error' ? <Icon name="wrong" /> : o.kind === 'plsql' ? <Icon name="info" /> : <Icon name="check" />}</span>
                  <span className="xt-out-no">#{o.index}</span>
                  <code className="xt-out-sql">{o.sql.replace(/\s+/g, ' ').slice(0, 90)}{o.sql.length > 90 ? '…' : ''}</code>
                  <span className="xt-out-msg">{o.message.split('\n')[0]}</span>
                  <span className="text-xs text-muted">{o.ms} ms</span>
                </div>
                {o.message.includes('\n') && <p className="text-xs xt-out-hint">{o.message.split('\n').slice(1).join(' ')}</p>}
                {o.kind === 'rows' && o.columns && (
                  <div className="xt-out-grid">
                    {o.rows && o.rows.length === 0
                      ? <p className="text-xs text-muted" style={{ margin: '4px 0' }}>0 rows — columns: {o.columns.join(', ')}</p>
                      : <ResultsGrid result={{ columns: o.columns, rows: o.rows ?? [] }} />}
                    {o.truncated && <p className="text-xs text-muted">Showing the first 500 rows.</p>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-8" style={{ justifyContent: 'space-between' }}>
          <button className="btn btn-ghost btn-sm" disabled={idx <= 0} onClick={() => { onSave(); setTab(order[idx - 1]); setOutput(null); }}>← Previous</button>
          {idx < order.length - 1
            ? <button className="btn btn-primary btn-sm" onClick={() => { onSave(); setTab(order[idx + 1]); setOutput(null); }}>Save &amp; next →</button>
            : <button className="btn btn-gold btn-sm" onClick={onSubmit} disabled={submitting}>{submitting ? 'Submitting…' : <><Icon name="correct" /> Submit test</>}</button>}
        </div>
      </div>
    </div>
  );
}
