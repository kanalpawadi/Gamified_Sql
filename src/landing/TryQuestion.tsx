import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Question } from '../data/index';
import { navigate } from './nav';
import { savePending } from './pendingQuery';

export const DOMAIN_LABEL: Record<Question['domain'], string> = {
  company_hr: 'Company HR', retail: 'Retail', campus: 'Campus',
};

/** A real question with a query box. Running it needs a login; the query is kept. */
export function TryQuestion({ question, starter = '', heading: Heading = 'h2' }: {
  question: Question; starter?: string; heading?: 'h1' | 'h2';
}) {
  const [sql, setSql] = useState(starter);

  const run = () => {
    savePending({ questionId: question.id, sql, title: question.title });
    navigate('/login');
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
  };

  return (
    <div className="lp-try">
      <div className="lp-try-top">
        <div className="lp-try-meta">
          <span>{DOMAIN_LABEL[question.domain]}</span>
          <strong>{question.difficulty}</strong>
          <span>{question.points} XP</span>
        </div>
        <Heading>{question.title}</Heading>
        <p>{question.prompt}</p>
      </div>
      <div className="lp-try-editor">
        <label htmlFor="lp-sql">Your query</label>
        <textarea
          id="lp-sql" rows={6} spellCheck={false} autoCapitalize="off" autoCorrect="off"
          placeholder="SELECT …" value={sql}
          onChange={(e) => setSql(e.target.value)} onKeyDown={onKeyDown}
        />
      </div>
      <div className="lp-try-run">
        <button type="button" className="lp-btn lp-btn-gold" onClick={run}>Run query</button>
        <span>Log in to run it. Your query is kept.</span>
      </div>
    </div>
  );
}
