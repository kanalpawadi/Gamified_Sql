import { Fragment, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { allQuestions } from '../data/index';
import { lessons, type Lesson } from '../data/lessons';
import { lessonResults, type LessonResult } from '../data/lessonResults';
import { AdSlot } from './AdSlot';
import { usePageInfo } from './pageInfo';
import { Link } from './SiteHeader';
import { DOMAIN_LABEL } from './TryQuestion';

/** Turns `code` and **bold** in lesson text into elements. */
function Rich({ text }: { text: string }) {
  return <>{text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, i): ReactNode => {
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return <Fragment key={i}>{part}</Fragment>;
  })}</>;
}

const KEYWORDS = 'SELECT|DISTINCT|FROM|WHERE|AND|OR|NOT|IN|BETWEEN|LIKE|IS|NULL|ORDER|GROUP|BY|ASC|DESC|LIMIT|OFFSET|HAVING|JOIN|LEFT|INNER|ON|AS|EXISTS|WITH|OVER|PARTITION|COUNT|SUM|AVG|MIN|MAX|ROUND|COALESCE|RANK|ROW_NUMBER|DENSE_RANK|LAG|LEAD|LOWER';
const SQL_PARTS = new RegExp(`('[^']*'|\\b(?:${KEYWORDS})\\b)`);

function Sql({ sql }: { sql: string }) {
  return (
    <pre className="lp-sql" tabIndex={0}><code>{sql.split(SQL_PARTS).map((part, i) =>
      i % 2 ? <span key={i} className={part.startsWith("'") ? 'lp-sql-text' : 'lp-sql-word'}>{part}</span> : part)}</code></pre>
  );
}

function ResultTable({ result }: { result: LessonResult }) {
  const isNumber = result.columns.map((_, c) => result.rows.every((r) => r[c] === null || typeof r[c] === 'number'));
  return (
    <div className="lp-result" tabIndex={0} role="group" aria-label="Query result">
      <table>
        <thead><tr>{result.columns.map((c, i) => <th key={i} scope="col" className={isNumber[i] ? 'lp-num' : undefined}>{c}</th>)}</tr></thead>
        <tbody>
          {result.rows.map((row, r) => (
            <tr key={r}>{row.map((v, c) => <td key={c} className={isNumber[c] ? 'lp-num' : undefined}>{v === null ? <em>NULL</em> : v}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const WRONG_LABEL = { error: 'Wrong: gives an error', 'no rows': 'Wrong: returns no rows', 'wrong rows': 'Wrong: runs, but the result is not what you want' };

function LessonPage({ lesson }: { lesson: Lesson }) {
  usePageInfo(`/learn/${lesson.slug}`, `${lesson.title} | SQLQuestByKP`, lesson.summary);
  const at = lessons.indexOf(lesson);
  const prev = lessons[at - 1];
  const next = lessons[at + 1];
  const results = lessonResults[lesson.slug] ?? [];
  let shown = 0;
  return (
    <div className="lp-wrap lp-learn">
      <Link to="/learn" className="lp-learn-back">All lessons</Link>
      <article className="lp-lesson">
        <p className="lp-lesson-step">Lesson {at + 1} of {lessons.length} <span className={`lp-level-tag lp-level-tag-${lesson.level}`}>{lesson.level}</span></p>
        <h1>{lesson.title}</h1>
        <p className="lp-lesson-lead">{lesson.summary}</p>

        {lesson.body.map((b, i) => {
          if ('h' in b) return <h2 key={i}>{b.h}</h2>;
          if ('p' in b) return <p key={i}><Rich text={b.p} /></p>;
          if ('list' in b) return <ul key={i}>{b.list.map((t) => <li key={t}><Rich text={t} /></li>)}</ul>;
          const result = results[shown++];
          return (
            <div key={i} className="lp-example">
              <p className="lp-example-db">{DOMAIN_LABEL[b.db]} database</p>
              <Sql sql={b.sql} />
              {result && <ResultTable result={result} />}
              {b.after && <p className="lp-example-after"><Rich text={b.after} /></p>}
            </div>
          );
        })}

        <AdSlot />

        <h2>Common mistakes</h2>
        {lesson.mistakes.map((m) => (
          <section key={m.title} className="lp-mistake">
            <h3>{m.title}</h3>
            <p><Rich text={m.text} /></p>
            <p className="lp-mark lp-mark-bad"><X size={16} aria-hidden /> {WRONG_LABEL[m.wrongGives]}</p>
            <Sql sql={m.wrong} />
            <p className="lp-mark lp-mark-good"><Check size={16} aria-hidden /> Right</p>
            <Sql sql={m.right} />
          </section>
        ))}

        <h2>Remember</h2>
        <ul>{lesson.remember.map((t) => <li key={t}><Rich text={t} /></li>)}</ul>

        <h2>Now practise it</h2>
        <p>Try these questions on the same kind of data. You need a free account to run your query.</p>
        <ul className="lp-practice">
          {lesson.practice.map((id) => {
            const q = allQuestions.find((x) => x.id === id);
            return q && (
              <li key={id}><Link to={`/questions/${id}`}><span>{q.title}</span><small>{DOMAIN_LABEL[q.domain]}, {q.difficulty}</small></Link></li>
            );
          })}
        </ul>
        <AdSlot />
      </article>
      <nav className="lp-lesson-nav" aria-label="Lessons">
        {prev && <Link to={`/learn/${prev.slug}`}><small><ArrowLeft size={14} aria-hidden /> Previous</small><span>{prev.name}</span></Link>}
        {next && <Link to={`/learn/${next.slug}`} className="lp-lesson-next"><small>Next <ArrowRight size={14} aria-hidden /></small><span>{next.name}</span></Link>}
      </nav>
    </div>
  );
}

function LessonList() {
  usePageInfo('/learn', 'Learn SQL: 12 short lessons with real examples | SQLQuestByKP', 'Free SQL lessons in simple English, from SELECT to window functions. Each one has real results, common mistakes and practice questions.');
  return (
    <div className="lp-wrap lp-learn">
      <h1>Learn SQL in {lessons.length} short lessons</h1>
      <p className="lp-lesson-lead">Start at the top if SQL is new to you, or open the topic you need. Every example shows its real result, and every lesson ends with questions to practise.</p>
      <ol className="lp-lessons">
        {lessons.map((l, i) => (
          <li key={l.slug}>
            <Link to={`/learn/${l.slug}`}>
              <span className="lp-lessons-n" aria-hidden>{i + 1}</span>
              <span className="lp-lessons-text"><strong>{l.name}</strong><span>{l.summary}</span></span>
              <span className={`lp-level-tag lp-level-tag-${l.level}`}>{l.level}</span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function Learn({ path }: { path: string }) {
  const lesson = lessons.find((l) => path === `/learn/${l.slug}`);
  return lesson ? <LessonPage key={lesson.slug} lesson={lesson} /> : <LessonList />;
}
