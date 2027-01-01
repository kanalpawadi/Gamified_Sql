import { useEffect, useMemo, useState } from 'react';
import { allQuestions, basicQuestions, intermediateQuestions, advancedQuestions } from '../data/index';
import type { Question } from '../data/index';
import { LeetCodeSchemaView } from '../components/LeetCodeSchemaView';
import { Link, SiteFooter, SiteHeader } from './SiteHeader';
import { DOMAIN_LABEL, TryQuestion } from './TryQuestion';
import './landing.css';

const HERO_ID = 'i006';
const HERO_SQL = `SELECT department, COUNT(*) AS employee_count
FROM employees
GROUP BY department
HAVING COUNT(*) >= 3;`;

const LEVELS = [
  { n: basicQuestions.length, name: 'Basic', text: 'SELECT, WHERE, ORDER BY, LIKE, COUNT, SUM and AVG' },
  { n: intermediateQuestions.length, name: 'Intermediate', text: 'JOIN, GROUP BY, HAVING, self joins and subqueries' },
  { n: advancedQuestions.length, name: 'Advanced', text: 'CTEs, RANK, LEAD, PARTITION BY and NOT EXISTS' },
];

const INSIDE = [
  ['Mistakes explained', 'Forgot a WHERE or used the wrong JOIN? It names the gap, not just “wrong answer”.'],
  ['Hints when stuck', 'Open hints one at a time. Some cost a little XP.'],
  ['XP, streaks and badges', 'Earn badges such as JOIN Master and Week Warrior.'],
  ['Certificates', 'Download a PDF certificate for what you complete.'],
  ['Lab experiments', 'For college students. Your teacher approves you first.'],
  ['External tests', 'For approved students: lab exams in a MySQL or PL/SQL style workbench.'],
];

const TOPIC_LABEL: Record<string, string> = { cte: 'CTE', join: 'JOIN', where: 'WHERE', having: 'HAVING', group_by: 'GROUP BY', order_by: 'ORDER BY', case: 'CASE', union: 'UNION', null: 'NULL', like: 'LIKE' };
const topicLabel = (t: string) => TOPIC_LABEL[t] ?? (t.charAt(0).toUpperCase() + t.slice(1)).replace(/_/g, ' ');

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

function useTitle(title: string) {
  useEffect(() => { document.title = title; }, [title]);
}

function Home() {
  useTitle('SQLQuestByKP: learn SQL by writing SQL');
  const hero = allQuestions.find((q) => q.id === HERO_ID) ?? allQuestions[0];
  useEffect(() => {
    if (window.location.hash === '#inside') document.getElementById('inside')?.scrollIntoView();
  }, []);
  return (
    <>
      <section className="lp-wrap lp-hero">
        <div className="lp-hero-text">
          <h1>Learn SQL by writing SQL.</h1>
          <p>{allQuestions.length} practice questions on three practice databases. Type your query in the browser, run it, and see what you got wrong.</p>
          <div className="lp-actions">
            <Link to="/login/new" className="lp-btn lp-btn-primary">Create free account</Link>
            <Link to="/questions" className="lp-btn lp-btn-line">See the questions</Link>
          </div>
        </div>
        <TryQuestion question={hero} starter={hero.id === HERO_ID ? HERO_SQL : ''} />
      </section>

      <section className="lp-wrap lp-levels">
        <h2>Start easy, end with window functions</h2>
        <div>
          {LEVELS.map((l) => (
            <div key={l.name} className="lp-level">
              <span className="lp-level-n">{l.n}</span>
              <span className="lp-level-name">{l.name}</span>
              <span className="lp-level-text">{l.text}</span>
            </div>
          ))}
        </div>
      </section>

      <section id="inside" className="lp-inside">
        <div className="lp-wrap">
          <h2>What you get after logging in</h2>
          <div className="lp-inside-grid">
            {INSIDE.map(([h, p]) => <div key={h}><h3>{h}</h3><p>{p}</p></div>)}
          </div>
        </div>
      </section>
    </>
  );
}

function QuestionList() {
  useTitle('SQL questions | SQLQuestByKP');
  const [level, setLevel] = useState<'all' | Question['difficulty']>('all');
  const [topic, setTopic] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of allQuestions) for (const t of q.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 14);
  }, []);

  const s = search.trim().toLowerCase();
  // Level buttons count what the search and topic leave, so the numbers add up.
  const base = allQuestions.filter((q) =>
    (!topic || q.tags.includes(topic))
    && (!s || q.title.toLowerCase().includes(s) || q.prompt.toLowerCase().includes(s) || q.tags.some((t) => topicLabel(t).toLowerCase().includes(s))));
  const rows = base.filter((q) => level === 'all' || q.difficulty === level);

  return (
    <div className="lp-wrap lp-q">
      <div className="lp-q-head">
        <h1>{allQuestions.length} SQL questions. Pick one and solve it.</h1>
        <p>Look through every question for free. Log in when you want to run a query.</p>
      </div>
      <div className="lp-q-cols">
        <section className="lp-q-main" aria-label="Questions">
          <div className="lp-q-tools">
            <div role="group" aria-label="Filter by level" className="lp-chips">
              {(['all', ...DIFFICULTIES] as const).map((d) => (
                <button key={d} type="button" aria-pressed={level === d} onClick={() => setLevel(d)}>
                  {d} {d === 'all' ? base.length : base.filter((q) => q.difficulty === d).length}
                </button>
              ))}
            </div>
            <input type="search" aria-label="Search questions" placeholder="Search questions" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {topic && (
            <p className="lp-q-topic">Topic: <strong>{topicLabel(topic)}</strong> <button type="button" onClick={() => setTopic(null)}>Show all topics</button></p>
          )}
          {rows.length === 0 ? (
            <p className="lp-q-empty">No questions match. Try another word or level.</p>
          ) : (
            <div className="lp-table-box">
              <table>
                <thead><tr><th scope="col">Question</th><th scope="col">Topic</th><th scope="col">Level</th><th scope="col" className="lp-num">XP</th></tr></thead>
                <tbody>
                  {rows.map((q) => (
                    <tr key={q.id}>
                      <th scope="row"><Link to={`/questions/${q.id}`}>{q.title}</Link></th>
                      <td>{topicLabel(q.tags[0] ?? '')}</td>
                      <td className={`lp-d-${q.difficulty}`}>{q.difficulty}</td>
                      <td className="lp-num">{q.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <aside>
          <h2>Topics</h2>
          <div className="lp-topics">
            {topics.map(([t, n]) => (
              <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(topic === t ? null : t)}>
                <span>{topicLabel(t)}</span><span>{n}</span>
              </button>
            ))}
          </div>
          <div className="lp-q-more">
            <h2>Also inside</h2>
            <p>Badges, streaks and PDF certificates. College students also get labs, once their teacher approves them.</p>
            <Link to="/login/new" className="lp-btn lp-btn-dark">Create free account</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

function QuestionPage({ question }: { question: Question }) {
  useTitle(`${question.title} | SQLQuestByKP`);
  return (
    <div className="lp-wrap lp-one">
      <Link to="/questions" className="lp-back">All questions</Link>
      <div className="lp-one-cols">
        <TryQuestion key={question.id} question={question} heading="h1" />
        <section className="lp-one-tables">
          <h2>{DOMAIN_LABEL[question.domain]} tables</h2>
          <LeetCodeSchemaView schemaSQL={question.schemaSQL} seedSQL={question.seedSQL} />
        </section>
      </div>
    </div>
  );
}

const CONTACT = 'kanalpawadi@gmail.com';

// Keep this true: update it when the site starts storing or sending something new.
function Privacy() {
  useTitle('Privacy | SQLQuestByKP');
  return (
    <div className="lp-wrap lp-text">
      <h1>Privacy</h1>
      <p>SQLQuestByKP is a free site for practising SQL. This page says what it keeps about you and why. Last updated: 1 January 2027.</p>

      <h2>What we keep</h2>
      <ul>
        <li><strong>Google login:</strong> your name, email address and profile picture link, sent by Google when you log in. We never see your Google password, and we can’t open your Gmail, Drive or other Google data.</li>
        <li><strong>College login:</strong> your name, PRN, class section and password. The password is stored in scrambled (hashed) form.</li>
        <li><strong>Your work:</strong> the queries you run on practice questions, lab and test answers, marks, badges, certificates and when you were last active.</li>
        <li><strong>Notifications:</strong> if you turn them on, the address your browser gives us to send them.</li>
      </ul>

      <h2>What we use it for</h2>
      <p>To log you in, save your progress, run labs and tests, and send class notices. We don’t show ads, and we don’t sell your data.</p>

      <h2>Who can see it</h2>
      <ul>
        <li><strong>Teachers on this site</strong> can see student accounts and work.</li>
        <li><strong>Services that run the site:</strong> Supabase stores the data and Vercel hosts the site. Test answers can be sent to Groq, an AI service, to suggest marks. A teacher checks the marks before they are released. Fonts and the SQL engine load from Google Fonts and Cloudflare, which see your IP address.</li>
      </ul>

      <h2>On your device</h2>
      <p>Your browser keeps your login, XP, streak and drafts, so the site works when you come back. We don’t use advertising or tracking cookies.</p>

      <h2>See or delete your data</h2>
      <p>We keep your data until your account is deleted. To see, correct or delete it, write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. College students can also ask their teacher.</p>
    </div>
  );
}

export default function PublicSite({ path }: { path: string }) {
  const id = path.startsWith('/questions/') ? path.slice('/questions/'.length) : null;
  const question = id ? allQuestions.find((q) => q.id === id) : undefined;
  const list = path.startsWith('/questions');
  return (
    <div className={`lp ${list ? 'lp-dark' : ''}`}>
      <SiteHeader />
      <main>{path === '/privacy' ? <Privacy /> : question ? <QuestionPage question={question} /> : list ? <QuestionList /> : <Home />}</main>
      <SiteFooter />
    </div>
  );
}
