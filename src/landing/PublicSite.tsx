import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { allQuestions } from '../data/index';
import type { Question } from '../data/index';
import { LeetCodeSchemaView } from '../components/LeetCodeSchemaView';
import { orReload } from '../lib/orReload';
import { useVisit } from './nav';
import { usePageInfo } from './pageInfo';
import { Link, SiteFooter, SiteHeader } from './SiteHeader';
import { DOMAIN_LABEL, TryQuestion } from './TryQuestion';
import { DomainShowcase } from './DomainShowcase';
import heroSqlStudioImg from '../assets/images/hero-sql-studio.webp';
import mistakesIcon from '../assets/images/icon-mistakes.webp';
import hintsIcon from '../assets/images/icon-hints.webp';
import xpIcon from '../assets/images/icon-xp.webp';
import certificatesIcon from '../assets/images/icon-certificates.webp';
import labsIcon from '../assets/images/icon-labs.webp';
import testsIcon from '../assets/images/icon-tests.webp';
import './landing.css';

const Learn = lazy(orReload(() => import('./Learn')));

const HERO_ID = 'i006';
const HERO_SQL = `SELECT department, COUNT(*) AS employee_count
FROM employees
GROUP BY department
HAVING COUNT(*) >= 3;`;

const countOf = (d: Question['difficulty']) => allQuestions.filter((q) => q.difficulty === d).length;

// Same levels and counts as the filter buttons these link to.
const LEVELS = [
  { id: 'easy', n: countOf('easy'), name: 'Easy', text: 'SELECT, WHERE, ORDER BY, LIKE, COUNT, SUM and AVG', topics: ['SELECT', 'WHERE', 'ORDER BY', 'COUNT'] },
  { id: 'medium', n: countOf('medium'), name: 'Medium', text: 'JOIN, GROUP BY, HAVING, self joins and subqueries', topics: ['JOIN', 'GROUP BY', 'HAVING', 'Subqueries'] },
  { id: 'hard', n: countOf('hard'), name: 'Hard', text: 'CTEs, RANK, LEAD, PARTITION BY and NOT EXISTS', topics: ['CTE', 'RANK()', 'PARTITION BY', 'EXISTS'] },
] as const;

const INSIDE = [
  { icon: mistakesIcon, title: 'Mistakes explained', text: 'Forgot a WHERE or used the wrong JOIN? It names the gap, not just “wrong answer”.' },
  { icon: hintsIcon, title: 'Hints when stuck', text: 'Open hints one at a time. Some cost a little XP.' },
  { icon: xpIcon, title: 'XP, streaks and badges', text: 'Earn badges such as JOIN Master and Week Warrior.' },
  { icon: certificatesIcon, title: 'Certificates', text: 'Download a PDF certificate for what you complete.' },
  { icon: labsIcon, title: 'Lab experiments', text: 'For college students. Your teacher approves you first.' },
  { icon: testsIcon, title: 'External tests', text: 'For approved students: lab exams in a MySQL or PL/SQL style workbench.' },
] as const;

const TOPIC_LABEL: Record<string, string> = { cte: 'CTE', join: 'JOIN', where: 'WHERE', having: 'HAVING', group_by: 'GROUP BY', order_by: 'ORDER BY', case: 'CASE', union: 'UNION', null: 'NULL', like: 'LIKE' };
const topicLabel = (t: string) => TOPIC_LABEL[t] ?? (t.charAt(0).toUpperCase() + t.slice(1)).replace(/_/g, ' ');

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

function Home() {
  usePageInfo('/', 'SQLQuestByKP: learn SQL by writing SQL', `Practise SQL free in your browser. ${allQuestions.length} questions from SELECT to window functions on three sample databases, with hints and instant checking.`);
  const hero = allQuestions.find((q) => q.id === HERO_ID) ?? allQuestions[0];
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  return (
    <>
      <section className="lp-wrap lp-hero">
        <div className="lp-hero-text">
          <span className="lp-hero-pill">Interactive In-Browser SQL Studio</span>
          <h1>Learn SQL by writing SQL.</h1>
          <p>{allQuestions.length} practice questions on three practice databases. Type your query in the browser, run it, and see what you got wrong.</p>
          <div className="lp-actions">
            <Link to="/login/new" className="lp-btn lp-btn-primary">Create free account</Link>
            <Link to="/questions" className="lp-btn lp-btn-line">See the questions</Link>
          </div>
          <div className="lp-hero-visual">
            <img
              src={heroSqlStudioImg}
              alt="Relational database tables connected to an interactive SQL query terminal"
            />
            <div className="lp-hero-stats" aria-label="Platform highlights">
              <span><strong>{allQuestions.length}</strong> Questions</span>
              <span><strong>3</strong> Databases</span>
              <span><strong>No</strong> setup</span>
            </div>
          </div>
        </div>
        <TryQuestion question={hero} starter={hero.id === HERO_ID ? HERO_SQL : ''} />
      </section>

      <DomainShowcase />

      <section className="lp-wrap lp-levels">
        <div className="lp-levels-intro">
          <span className="lp-eyebrow">Structured Learning Path</span>
          <h2>Start easy, end with window functions</h2>
          <p>Progress from foundational queries to analytical SQL used in real engineering teams.</p>
          <p>New to SQL? <Link to="/learn" className="lp-learn-link">Read the short lessons first</Link></p>
        </div>
        <div className="lp-levels-list">
          {LEVELS.map((l) => (
            <Link
              key={l.name}
              to={`/questions?level=${l.id}`}
              className={`lp-level lp-level-link lp-level-${l.id}`}
            >
              <div className="lp-level-top">
                <span className="lp-level-n">{l.n}</span>
                <div className="lp-level-meta">
                  <span className="lp-level-name">{l.name}</span>
                  <span className="lp-level-text">{l.text}</span>
                </div>
                <ArrowRight size={18} className="lp-level-arrow" aria-hidden="true" />
              </div>
              <div className="lp-level-topics">
                {l.topics.map((t) => <span key={t}>{t}</span>)}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section id="inside" className="lp-inside">
        <div className="lp-wrap">
          <h2>What you get after logging in</h2>
          <div className="lp-inside-grid">
            {INSIDE.map(({ icon, title, text }) => (
              <div key={title} className="lp-inside-card">
                <img src={icon} alt="" width={76} height={76} loading="lazy" className="lp-inside-icon" />
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

function QuestionList() {
  usePageInfo('/questions', 'SQL practice questions with sample data | SQLQuestByKP', `${allQuestions.length} SQL practice questions: easy, medium and hard. JOIN, GROUP BY, subqueries, CTEs and window functions.`);
  const [level, setLevel] = useState<'all' | Question['difficulty']>(() => {
    const p = new URLSearchParams(window.location.search).get('level');
    return p === 'easy' || p === 'medium' || p === 'hard' ? p : 'all';
  });
  const [domain, setDomain] = useState<'all' | Question['domain']>(() => {
    const d = new URLSearchParams(window.location.search).get('domain');
    return d === 'company_hr' || d === 'retail' || d === 'campus' ? d : 'all';
  });
  const [topic, setTopic] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const topics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of allQuestions) for (const t of q.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 14);
  }, []);

  const s = search.trim().toLowerCase();
  // Level buttons count what the search, domain and topic leave, so the numbers add up.
  const base = allQuestions.filter((q) =>
    (domain === 'all' || q.domain === domain)
    && (!topic || q.tags.includes(topic))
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
            <div role="group" aria-label="Filter by database" className="lp-chips lp-chips-domain">
              {(['all', 'company_hr', 'retail', 'campus'] as const).map((d) => (
                <button key={d} type="button" aria-pressed={domain === d} onClick={() => setDomain(d)}>
                  {d === 'all' ? 'All DBs' : DOMAIN_LABEL[d]}
                </button>
              ))}
            </div>
            <input type="search" aria-label="Search questions" placeholder="Search questions" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {topic && (
            <p className="lp-q-topic">Topic: <strong>{topicLabel(topic)}</strong> <button type="button" onClick={() => setTopic(null)}>Show all topics</button></p>
          )}
          {rows.length === 0 ? (
            <p className="lp-q-empty">No questions match. Try another word, database, or level.</p>
          ) : (
            <div className="lp-table-box">
              <table>
                <thead><tr><th scope="col">Question</th><th scope="col">Database</th><th scope="col">Topic</th><th scope="col">Level</th><th scope="col" className="lp-num">XP</th></tr></thead>
                <tbody>
                  {rows.map((q) => (
                    <tr key={q.id}>
                      <th scope="row"><Link to={`/questions/${q.id}`}>{q.title}</Link></th>
                      <td><span className="lp-q-domain-pill">{DOMAIN_LABEL[q.domain]}</span></td>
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
  usePageInfo(`/questions/${question.id}`, `${question.title} | SQLQuestByKP`, `SQL practice question (${question.difficulty}): ${question.prompt}`);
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
  usePageInfo('/privacy', 'Privacy | SQLQuestByKP', 'What SQLQuestByKP keeps about you, why, and how to delete it.');
  return (
    <div className="lp-wrap lp-text">
      <h1>Privacy</h1>
      <p>SQLQuestByKP is a free site for practising SQL. This page says what it keeps about you and why. Last updated: 2 January 2027.</p>

      <h2>What we keep</h2>
      <ul>
        <li><strong>Google login:</strong> your name, email address and profile picture link, sent by Google when you log in. We never see your Google password, and we can’t open your Gmail, Drive or other Google data.</li>
        <li><strong>College login:</strong> your name, PRN, class section and password. The password is stored in scrambled (hashed) form.</li>
        <li><strong>Your work:</strong> the queries you run on practice questions, lab and test answers, marks, badges, certificates and when you were last active.</li>
        <li><strong>Notifications:</strong> if you turn them on, the address your browser gives us to send them.</li>
      </ul>

      <h2>What we use it for</h2>
      <p>To log you in, save your progress, run labs and tests, and send class notices. We don’t sell your data.</p>

      <h2>Ads</h2>
      <p>The public lesson pages may show ads from Google AdSense, to help pay for the site. Visitors and people logged in with Google can see them. College (PRN) students and teachers don’t see ads, and there are none in practice, labs, tests or teacher pages. We don’t give Google your name, PRN, email, answers or marks for ads.</p>
      <ul>
        <li>Third-party vendors, including Google, use cookies to serve ads based on a person’s earlier visits to this website or other websites.</li>
        <li>Google’s advertising cookies let Google and its partners serve ads based on visits to this site and other sites on the internet.</li>
        <li>We ask Google for non-personalised ads. These are not chosen from your past activity, but Google can still use cookies to limit repeated ads, count views and stop fraud.</li>
        <li>You can turn off personalised ads in <a href="https://www.google.com/settings/ads">Google Ads Settings</a> or at <a href="https://www.aboutads.info/choices/">aboutads.info</a>. Google explains more in <a href="https://policies.google.com/technologies/partner-sites">how it uses data from sites like this</a>.</li>
      </ul>

      <h2>Who can see it</h2>
      <ul>
        <li><strong>Teachers on this site</strong> can see student accounts and work.</li>
        <li><strong>Services that run the site:</strong> Supabase stores the data and Vercel hosts the site. Test answers can be sent to Groq, an AI service, to suggest marks. A teacher checks the marks before they are released. Fonts and the SQL engine load from Google Fonts and Cloudflare, which see your IP address.</li>
      </ul>

      <h2>On your device</h2>
      <p>Your browser keeps your login, XP, streak and drafts, so the site works when you come back. When a lesson page shows an ad, Google may also store cookies, as explained under Ads.</p>

      <h2>See or delete your data</h2>
      <p>We keep your data until your account is deleted. To see, correct or delete it, write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. College students can also ask their teacher.</p>
    </div>
  );
}

export default function PublicSite({ path }: { path: string }) {
  const id = path.startsWith('/questions/') ? path.slice('/questions/'.length) : null;
  const question = id ? allQuestions.find((q) => q.id === id) : undefined;
  const list = path.startsWith('/questions');
  const visit = useVisit();
  return (
    <div className={`lp ${list ? 'lp-dark' : ''}`}>
      <SiteHeader />
      <main>{path === '/privacy' ? <Privacy /> : path === '/learn' || path.startsWith('/learn/') ? <Suspense fallback={null}><Learn path={path} /></Suspense> : question ? <QuestionPage question={question} /> : list ? <QuestionList key={visit} /> : <Home />}</main>
      <SiteFooter />
    </div>
  );
}
