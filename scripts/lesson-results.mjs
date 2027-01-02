// Runs every query in src/data/lessons.ts on the sample data, checks it, and
// writes the real results to src/data/lessonResults.ts.
// Use:  node scripts/lesson-results.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import initSqlJs from 'sql.js';

const src = (p) => fileURLToPath(new URL(`../src/data/${p}`, import.meta.url));
const load = async (p) => (await runnerImport(src(p), { configFile: false, logLevel: 'error' })).module;
const [{ lessons }, { domainSchemas }, { allQuestions }] = await Promise.all([load('lessons.ts'), load('domains.ts'), load('index.ts')]);

const SQL = await initSqlJs();
function run(db, sql) {
  const d = new SQL.Database();
  try {
    d.run(domainSchemas[db].schemaSQL);
    d.run(domainSchemas[db].seedSQL);
    const r = d.exec(sql)[0];
    return { columns: r?.columns ?? [], rows: r?.values ?? [] };
  } finally { d.close(); }
}

const problems = [];
const tidy = (s) => s.toLowerCase().replace(/--.*$/gm, '').replace(/[\s;]+/g, '');
const answers = new Map(allQuestions.map((q) => [tidy(q.solutionSQL), q.id]));
const ids = new Set(allQuestions.map((q) => q.id));
const notAnswer = (slug, sql) => { const id = answers.get(tidy(sql)); if (id) problems.push(`${slug}: gives away the answer of ${id}`); };

const results = {};
for (const l of lessons) {
  for (const id of l.practice) if (!ids.has(id)) problems.push(`${l.slug}: no question ${id}`);
  results[l.slug] = l.body.filter((b) => 'sql' in b).map((b) => {
    notAnswer(l.slug, b.sql);
    const r = run(b.db, b.sql);
    if (!r.rows.length) problems.push(`${l.slug}: an example returns no rows`);
    return r;
  });
  for (const m of l.mistakes) {
    notAnswer(l.slug, m.right);
    const right = run(m.db, m.right);
    if (!right.rows.length) problems.push(`${l.slug}: "${m.title}" fix returns no rows`);
    let got, detail;
    try {
      const wrong = run(m.db, m.wrong);
      got = wrong.rows.length ? 'wrong rows' : 'no rows';
      detail = `${wrong.rows.length} rows, fixed ${right.rows.length} rows`;
      if (JSON.stringify(wrong) === JSON.stringify(right)) problems.push(`${l.slug}: "${m.title}" gives the same result when fixed`);
    } catch (e) { got = 'error'; detail = e.message; }
    if (got !== m.wrongGives) problems.push(`${l.slug}: "${m.title}" really gives: ${got}`);
    console.log(`${l.slug} | ${m.title} | ${got} | ${detail}`);
  }
}

if (problems.length) {
  console.error(`\nNot saved. Fix these first:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
writeFileSync(src('lessonResults.ts'), `// Made by scripts/lesson-results.mjs. Do not edit by hand.
export interface LessonResult { columns: string[]; rows: (string | number | null)[][] }

export const lessonResults: Record<string, LessonResult[]> = ${JSON.stringify(results, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, x) => `[${x.replace(/\s*\n\s*/g, ' ')}]`)};
`);
console.log(`\nSaved ${Object.values(results).flat().length} results for ${lessons.length} lessons.`);
