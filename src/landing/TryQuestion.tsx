import { useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Play, RotateCcw, Database, Code2, Lightbulb } from 'lucide-react';
import type { Question } from '../data/index';
import { parseSchemaSync } from '../lib/schemaParser';
import { navigate } from './nav';
import { savePending } from './pendingQuery';

export const DOMAIN_LABEL: Record<Question['domain'], string> = {
  company_hr: 'Company HR', retail: 'Retail', campus: 'Campus',
};

const QUICK_SNIPPETS = ['SELECT * FROM ', 'WHERE ', 'GROUP BY ', 'HAVING ', 'ORDER BY '];

/** A real question with a query box. Running it needs a login; the query is kept and runs after it. */
export function TryQuestion({ question, starter = '', heading: Heading = 'h2' }: {
  question: Question; starter?: string; heading?: 'h1' | 'h2';
}) {
  const [sql, setSql] = useState(starter);
  const [tab, setTab] = useState<'query' | 'tables'>('query');
  const [showHint, setShowHint] = useState(false);

  const tables = useMemo(
    () => parseSchemaSync(question.schemaSQL, question.seedSQL),
    [question.schemaSQL, question.seedSQL]
  );

  const run = () => {
    savePending({ questionId: question.id, sql, title: question.title });
    navigate('/login');
  };

  const resetQuery = () => {
    setSql(starter);
    setShowHint(false);
  };

  const insertSnippet = (snippet: string) => {
    setSql((prev) => {
      const trimmed = prev.trimEnd();
      if (!trimmed) return snippet;
      return `${trimmed}\n${snippet}`;
    });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run();
    }
  };

  return (
    <div className="lp-try">
      <div className="lp-try-top">
        <div className="lp-try-meta">
          <span className="lp-try-domain">{DOMAIN_LABEL[question.domain]}</span>
          <strong>{question.difficulty}</strong>
          <span>{question.points} XP</span>
        </div>
        <Heading>{question.title}</Heading>
        <p>{question.prompt}</p>
      </div>

      <div className="lp-try-tabs" role="tablist" aria-label="Sandbox view">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'query'}
          className={tab === 'query' ? 'active' : ''}
          onClick={() => setTab('query')}
        >
          <Code2 size={15} /> Query Editor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'tables'}
          className={tab === 'tables' ? 'active' : ''}
          onClick={() => setTab('tables')}
        >
          <Database size={15} /> Tables ({tables.length})
        </button>
      </div>

      {tab === 'query' ? (
        <div className="lp-try-editor">
          <div className="lp-try-terminal-chrome" aria-hidden="true">
            <span className="lp-dot red" />
            <span className="lp-dot yellow" />
            <span className="lp-dot green" />
            <span className="lp-terminal-file">query_{question.id}.sql</span>
          </div>
          <div className="lp-try-editor-bar">
            <label htmlFor={`lp-sql-${question.id}`}>SQL Query (Ctrl+Enter to run)</label>
            <div className="lp-try-snippets" aria-label="Quick SQL keywords">
              {QUICK_SNIPPETS.map((s) => (
                <button key={s} type="button" onClick={() => insertSnippet(s)}>
                  +{s.trim()}
                </button>
              ))}
            </div>
          </div>
          <textarea
            id={`lp-sql-${question.id}`}
            rows={5}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="SELECT …"
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
      ) : (
        <div className="lp-try-schema-peek">
          {tables.map((t) => (
            <div key={t.tableName} className="lp-peek-table">
              <div className="lp-peek-title">
                <strong>{t.tableName}</strong>
                <span>{t.columns.length} cols</span>
              </div>
              <div className="lp-peek-cols">
                {t.columns.map((c) => (
                  <span key={c.name} className={c.isPk ? 'pk' : ''}>
                    {c.name} <em>{c.type}</em>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="lp-try-run">
        <button
          type="button"
          className="lp-btn lp-btn-gold"
          onClick={run}
        >
          <Play size={16} /> Run query
        </button>
        {sql !== starter && (
          <button type="button" className="lp-btn lp-btn-ghost-sm" onClick={resetQuery} title="Reset query">
            <RotateCcw size={15} /> Reset
          </button>
        )}
        {question.hints?.length > 0 && (
          <button
            type="button"
            className="lp-btn lp-btn-ghost-sm"
            onClick={() => setShowHint((v) => !v)}
          >
            <Lightbulb size={15} /> {showHint ? 'Hide hint' : 'Hint'}
          </button>
        )}
        <span>Log in to run it. Your query is kept.</span>
      </div>

      {showHint && question.hints?.[0] && (
        <div className="lp-try-hint">
          <strong>Hint:</strong> {question.hints[0].text}
        </div>
      )}

    </div>
  );
}
