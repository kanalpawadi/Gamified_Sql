// Workbench-style SQL runner for External Tests.
//
// Unlike the practice/lab engine (fresh database per query, fixed schema),
// a Workbench keeps ONE in-memory database for the whole test session so a
// student can CREATE TABLE, INSERT rows and then query them — like MySQL
// Workbench. Scripts run statement by statement and every statement gets its
// own output line (result grid, "N row(s) inserted", or an error), stopping at
// the first error just like Workbench does by default.
//
// The engine underneath is SQLite (sql.js), so common MySQL / Oracle syntax is
// translated first (AUTO_INCREMENT, ENUM, SHOW TABLES, DESC, SYSDATE, DUAL…).
// PL/SQL / stored-program blocks cannot run in the browser: they are detected
// and reported as "saved, not run" — the answer is still graded from its text.
import { getSqlJs, registerMySQLFunctions } from './sqlEngine';

export type StmtKind = 'rows' | 'ok' | 'error' | 'plsql';

export interface StmtOutput {
  index: number;            // 1-based statement number within the run
  sql: string;              // the statement as the student wrote it
  kind: StmtKind;
  message: string;
  columns?: string[];
  rows?: (string | number | null)[][];
  truncated?: boolean;
  ms: number;
}

export interface WorkbenchColumn { name: string; type: string; pk: boolean; notNull: boolean; fk?: string }
export interface WorkbenchTable { name: string; kind: 'table' | 'view'; columns: WorkbenchColumn[]; rowCount: number }

const MAX_ROWS = 500;
const HIDDEN_TABLES = new Set(['dual']);

// ── Splitting a script into statements ─────────────────────────────────────

const BLOCK_START = /^\s*(?:declare\b|begin\b(?!\s+(?:transaction|work|immediate|exclusive|deferred)\b)\s*(?!;)|create\s+(?:or\s+replace\s+)?(?:definer\s*=\s*\S+\s+)?(?:procedure|function|package|trigger|type\s+body)\b)/i;

/** Splits on `;` outside quotes/comments. Understands DELIMITER (MySQL),
 *  BEGIN…END blocks (triggers / PL/SQL) and a lone `/` line (Oracle). */
export function splitStatements(script: string): string[] {
  const out: string[] = [];
  let delimiter = ';';
  let buf = '';
  let i = 0;
  const n = script.length;

  const flush = () => {
    const s = buf.trim();
    if (s && stripComments(s).trim()) out.push(s);
    buf = '';
  };

  while (i < n) {
    // DELIMITER directive at the start of a line.
    if ((i === 0 || script[i - 1] === '\n') && buf.trim() === '') {
      const m = /^[ \t]*delimiter[ \t]+(\S+)[ \t]*(?:\r?\n|$)/i.exec(script.slice(i));
      if (m) { delimiter = m[1]; i += m[0].length; buf = ''; continue; }
      // Oracle: a lone "/" line ends the current block.
      const slash = /^[ \t]*\/[ \t]*(?:\r?\n|$)/.exec(script.slice(i));
      if (slash) { i += slash[0].length; continue; }
    }
    if (script[i] === '\n') {
      const slash = /^\n[ \t]*\/[ \t]*(?=\r?\n|$)/.exec(script.slice(i));
      if (slash) { buf += '\n'; flush(); i += slash[0].length; continue; }
    }

    const c = script[i];
    const next = script[i + 1];

    // Comments.
    if (c === '-' && next === '-') {
      const end = script.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      buf += script.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === '#' && delimiter === ';' && (i === 0 || /\s/.test(script[i - 1]))) {
      const end = script.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      buf += script.slice(i, stop);
      i = stop;
      continue;
    }
    if (c === '/' && next === '*') {
      const end = script.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      buf += script.slice(i, stop);
      i = stop;
      continue;
    }
    // Quoted strings / identifiers.
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < n) {
        if (script[j] === c) {
          if (script[j + 1] === c) { j += 2; continue; }
          break;
        }
        if (script[j] === '\\' && c !== '`') { j += 2; continue; }
        j++;
      }
      buf += script.slice(i, Math.min(j + 1, n));
      i = j + 1;
      continue;
    }

    // Delimiter.
    if (script.startsWith(delimiter, i)) {
      if (delimiter === ';' && BLOCK_START.test(stripComments(buf)) && !blockClosed(buf)) {
        buf += c;
        i++;
        continue;
      }
      if (delimiter === ';') buf += ';';
      flush();
      i += delimiter.length;
      continue;
    }

    buf += c;
    i++;
  }
  flush();
  return out;
}

function stripComments(s: string): string {
  return s
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''");
}

/** True once every BEGIN/CASE/IF/LOOP in a block has its END. */
function blockClosed(buf: string): boolean {
  const s = stripComments(buf).toLowerCase();
  const tokens = s.match(/\b(begin|case|end(?:\s+(?:if|loop|case|while|repeat|for))?|if|loop|while|repeat)\b/g) ?? [];
  let depth = 0;
  let opened = false;
  for (const t of tokens) {
    if (t === 'begin' || t === 'case' || t === 'if' || t === 'loop') { depth++; opened = true; }
    else if (t === 'end' || /^end\s+(if|loop|case)$/.test(t)) depth--;
    // WHILE … DO … END WHILE / REPEAT … END REPEAT (MySQL) open nothing and close nothing;
    // Oracle "WHILE x LOOP … END LOOP" balances through LOOP / END LOOP.
  }
  return opened && depth <= 0;
}

// ── Classifying + translating one statement ────────────────────────────────

const PLSQL_START = /^\s*(?:declare\b|begin\b(?!\s+(?:transaction|work|immediate|exclusive|deferred)\b)(?!\s*;)|create\s+(?:or\s+replace\s+)?(?:definer\s*=\s*\S+\s+)?(?:procedure|function|package|type\s+body)\b|create\s+or\s+replace\s+trigger\b|(?:call|exec|execute)\s+\w)/i;
const PLSQL_MARKERS = /(:new\.|:old\.|\bdbms_output\b|\braise_application_error\b|\bsignal\s+sqlstate\b|\bset\s+new\.|%type\b|%rowtype\b|\bexception\s+when\b|\belsif\b|\bdeclare\b|:=)/i;

function firstWords(s: string, count = 3): string {
  return stripComments(s).trim().split(/\s+/).slice(0, count).join(' ').toLowerCase();
}

/** MySQL / Oracle → SQLite for the common cases students write. */
export function translate(stmt: string): string {
  let s = stmt.replace(/;\s*$/, '');
  const INT_TYPE = String.raw`\b(?:tiny|small|medium|big)?int(?:eger)?\b\s*(?:\(\s*\d+\s*\))?\s*(?:unsigned\s+)?`;
  // id INT AUTO_INCREMENT PRIMARY KEY / id INT PRIMARY KEY AUTO_INCREMENT
  s = s.replace(new RegExp(INT_TYPE + String.raw`(?:not\s+null\s+)?auto_increment\s+primary\s+key`, 'gi'), 'INTEGER PRIMARY KEY AUTOINCREMENT');
  s = s.replace(new RegExp(INT_TYPE + String.raw`(?:not\s+null\s+)?primary\s+key\s+(?:not\s+null\s+)?auto_increment`, 'gi'), 'INTEGER PRIMARY KEY AUTOINCREMENT');
  s = s.replace(/\bauto_increment\b(\s*=\s*\d+)?/gi, '');
  s = s.replace(/\bgenerated\s+(?:always|by\s+default)(?:\s+on\s+null)?\s+as\s+identity(?:\s*\([^)]*\))?/gi, '');
  s = s.replace(/\benum\s*\((?:\s*'(?:[^']|'')*'\s*,?)+\)/gi, 'TEXT');
  s = s.replace(/\bunsigned\b/gi, '');
  // Table options after the closing bracket of CREATE TABLE.
  s = s.replace(/\)\s*((?:engine|(?:default\s+)?(?:charset|character\s+set)|collate)\s*=?\s*\w+\s*)+$/i, ')');
  s = s.replace(/\bsystimestamp\b/gi, 'CURRENT_TIMESTAMP');
  s = s.replace(/\bsysdate\b(?!\s*\()/gi, 'CURRENT_DATE');
  s = s.replace(/\bcurrent_date\s*\(\s*\)/gi, 'CURRENT_DATE');
  s = s.replace(/^\s*truncate\s+(?:table\s+)?/i, 'DELETE FROM ');
  // Oracle DATE 'yyyy-mm-dd' literal → plain string.
  s = s.replace(/\bdate\s+('\d{4}-\d{2}-\d{2}')/gi, '$1');
  return s;
}

function describeOk(sql: string, changes: number): string {
  const w = firstWords(sql, 4);
  const name = (re: RegExp) => (stripComments(sql).match(re)?.[1] ?? '').replace(/[`"[\]]/g, '');
  if (/^create (temporary )?table/.test(w)) return `Table ${name(/table\s+(?:if\s+not\s+exists\s+)?([`"\w.[\]]+)/i)} created`;
  if (/^create (or replace )?view/.test(w)) return `View ${name(/view\s+(?:if\s+not\s+exists\s+)?([`"\w.[\]]+)/i)} created`;
  if (/^create (unique )?index/.test(w)) return 'Index created';
  if (/^create trigger/.test(w)) return 'Trigger created';
  if (/^drop table/.test(w)) return 'Table dropped';
  if (/^drop view/.test(w)) return 'View dropped';
  if (/^drop/.test(w)) return 'Dropped';
  if (/^alter table/.test(w)) return 'Table altered';
  if (/^insert/.test(w)) return `${changes} row(s) inserted`;
  if (/^update/.test(w)) return `${changes} row(s) updated`;
  if (/^(delete|truncate)/.test(w)) return `${changes} row(s) deleted`;
  if (/^replace/.test(w)) return `${changes} row(s) affected`;
  return 'OK';
}

function friendlyError(sql: string, msg: string): string {
  const w = firstWords(sql, 4);
  if (/^alter table/.test(w) && /\b(modify|change|add\s+constraint|drop\s+constraint|add\s+(?:primary|foreign|unique|check)|alter\s+column)\b/i.test(sql)) {
    return `${msg}\nℹ️ This practice database can't run this form of ALTER TABLE. Your answer is still saved and checked by your teacher — you can also put the constraint directly in CREATE TABLE to test it.`;
  }
  if (/foreign key constraint failed/i.test(msg)) return `${msg} — a row points to a parent row that doesn't exist (or is still referenced).`;
  if (/unique constraint failed/i.test(msg)) return `${msg} — duplicate value for a PRIMARY KEY / UNIQUE column.`;
  if (/check constraint failed/i.test(msg)) return `${msg} — a value breaks a CHECK constraint.`;
  if (/not null constraint failed/i.test(msg)) return `${msg} — a NOT NULL column was left empty.`;
  return msg;
}

// ── The workbench ──────────────────────────────────────────────────────────

export class Workbench {
  private db: any;
  private constructor(db: any) { this.db = db; }

  static async create(): Promise<Workbench> {
    const SQL = await getSqlJs();
    const wb = new Workbench(null);
    wb.db = Workbench.freshDb(SQL);
    return wb;
  }

  private static freshDb(SQL: any): any {
    const db = new SQL.Database();
    registerMySQLFunctions(db);
    const fn = (name: string, f: (...a: any[]) => any) => { try { db.create_function(name, f); } catch { /* ignore */ } };
    fn('nvl', (a: any, b: any) => (a === null || a === undefined ? b : a));
    fn('to_date', (s: any) => s);
    fn('to_char', (v: any) => (v === null || v === undefined ? null : String(v)));
    fn('to_number', (v: any) => (v === null || v === undefined ? null : Number(v)));
    fn('mod', (a: any, b: any) => (a === null || b === null ? null : Number(a) % Number(b)));
    fn('sysdate', () => new Date().toISOString().slice(0, 10));
    fn('curtime', () => new Date().toISOString().slice(11, 19));
    fn('database', () => 'practice_db');
    db.run("CREATE TABLE dual (dummy TEXT); INSERT INTO dual VALUES ('X'); PRAGMA foreign_keys = ON;");
    return db;
  }

  async reset(): Promise<void> {
    const SQL = await getSqlJs();
    try { this.db?.close(); } catch { /* ignore */ }
    this.db = Workbench.freshDb(SQL);
  }

  close(): void {
    try { this.db?.close(); } catch { /* ignore */ }
    this.db = null;
  }

  /** Runs a script statement by statement; stops at the first error. */
  run(script: string, opts: { stopOnError?: boolean } = {}): StmtOutput[] {
    const stopOnError = opts.stopOnError ?? true;
    const out: StmtOutput[] = [];
    const statements = splitStatements(script);
    statements.forEach((raw, k) => {
      if (stopOnError && out.some((o) => o.kind === 'error')) return;
      out.push(this.runOne(raw, k + 1));
    });
    return out;
  }

  private runOne(raw: string, index: number): StmtOutput {
    const t0 = performance.now();
    const done = (o: Omit<StmtOutput, 'index' | 'sql' | 'ms'>): StmtOutput =>
      ({ index, sql: raw, ms: Math.round(performance.now() - t0), ...o });
    const clean = stripComments(raw).trim();
    const w = firstWords(raw, 3);

    // Statements with no SQLite equivalent.
    if (/^(use\s|create (database|schema)|drop (database|schema))/.test(w)) {
      return done({ kind: 'ok', message: 'OK — your tables are kept in one practice database for this test' });
    }
    if (/^set\s/.test(w) && !/^set\s+new\./i.test(clean)) {
      return done({ kind: 'ok', message: 'OK' }); // SET SERVEROUTPUT ON, SET @x = …, SET autocommit …
    }
    if (/^(start transaction|savepoint)/.test(w)) {
      return done({ kind: 'ok', message: 'OK' });
    }
    if (PLSQL_START.test(clean)) {
      return done({
        kind: 'plsql',
        message: 'PL/SQL block saved. It can’t run in the browser — your teacher checks it from your code.',
      });
    }

    // MySQL helpers.
    let sql = translate(raw);
    const showTables = /^\s*show\s+(?:full\s+)?tables\b/i.test(clean);
    const desc = clean.match(/^\s*(?:desc|describe|explain)\s+([`"\w.]+)\s*;?\s*$/i)
      ?? clean.match(/^\s*show\s+(?:full\s+)?columns\s+(?:from|in)\s+([`"\w.]+)/i);
    const showCreate = clean.match(/^\s*show\s+create\s+table\s+([`"\w.]+)/i);
    if (showTables) {
      sql = "SELECT name AS Tables FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' AND name <> 'dual' ORDER BY name";
    } else if (desc) {
      const t = desc[1].replace(/[`"]/g, '').split('.').pop()!;
      const table = this.tables().find((x) => x.name.toLowerCase() === t.toLowerCase());
      if (!table) return done({ kind: 'error', message: `Table '${t}' doesn't exist` });
      return done({
        kind: 'rows',
        message: `${table.columns.length} row(s) returned`,
        columns: ['Field', 'Type', 'Null', 'Key', 'References'],
        rows: table.columns.map((c) => [c.name, c.type || '—', c.notNull || c.pk ? 'NO' : 'YES', c.pk ? 'PRI' : c.fk ? 'MUL' : '', c.fk ?? '']),
      });
    } else if (showCreate) {
      const t = showCreate[1].replace(/[`"]/g, '');
      sql = `SELECT name AS "Table", sql AS "Create Table" FROM sqlite_master WHERE type = 'table' AND lower(name) = lower('${t.replace(/'/g, "''")}')`;
    }
    if (/^\s*(commit|rollback)\b/i.test(clean)) {
      try { this.db.run(sql); } catch { /* no open transaction — fine */ }
      return done({ kind: 'ok', message: /^\s*commit/i.test(clean) ? 'Commit complete' : 'Rollback complete' });
    }

    let stmt: any = null;
    try {
      stmt = this.db.prepare(sql);
      const columns: string[] = stmt.getColumnNames();
      const rows: (string | number | null)[][] = [];
      let truncated = false;
      while (stmt.step()) {
        if (rows.length >= MAX_ROWS) { truncated = true; break; }
        rows.push((stmt.get() as any[]).map((v) => (v === undefined ? null : v instanceof Uint8Array ? '[blob]' : v)));
      }
      if (columns.length > 0) {
        return done({
          kind: 'rows',
          message: `${rows.length}${truncated ? '+' : ''} row(s) returned`,
          columns, rows, truncated,
        });
      }
      return done({ kind: 'ok', message: describeOk(raw, this.db.getRowsModified()) });
    } catch (e: any) {
      const msg = String(e?.message ?? e ?? 'Unknown SQL error');
      if (PLSQL_MARKERS.test(clean)) {
        return done({
          kind: 'plsql',
          message: 'PL/SQL / stored-program code saved. It can’t run in the browser — your teacher checks it from your code.',
        });
      }
      return done({ kind: 'error', message: friendlyError(raw, msg) });
    } finally {
      try { stmt?.free(); } catch { /* ignore */ }
    }
  }

  /** Tables / views the student has created, with columns (for the sidebar). */
  tables(): WorkbenchTable[] {
    if (!this.db) return [];
    const res = this.db.exec(
      "SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    const list: WorkbenchTable[] = [];
    for (const [name, type] of (res[0]?.values ?? []) as [string, string][]) {
      if (HIDDEN_TABLES.has(name.toLowerCase())) continue;
      const q = name.replace(/"/g, '""');
      const info = this.db.exec(`PRAGMA table_info("${q}")`)[0]?.values ?? [];
      const fks = type === 'table' ? this.db.exec(`PRAGMA foreign_key_list("${q}")`)[0]?.values ?? [] : [];
      const fkBy: Record<string, string> = {};
      // foreign_key_list: id, seq, table, from, to, …
      for (const f of fks as any[][]) fkBy[String(f[3])] = `${f[2]}(${f[4] ?? ''})`;
      let rowCount = 0;
      try { rowCount = Number(this.db.exec(`SELECT COUNT(*) FROM "${q}"`)[0]?.values?.[0]?.[0] ?? 0); } catch { /* ignore */ }
      list.push({
        name,
        kind: type === 'view' ? 'view' : 'table',
        rowCount,
        // table_info: cid, name, type, notnull, dflt_value, pk
        columns: (info as any[][]).map((c) => ({
          name: String(c[1]), type: String(c[2] ?? ''), notNull: Number(c[3]) === 1, pk: Number(c[5]) > 0,
          fk: fkBy[String(c[1])],
        })),
      });
    }
    return list;
  }
}
