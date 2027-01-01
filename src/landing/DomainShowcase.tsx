import { useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Database, KeyRound, Table2 } from 'lucide-react';
import { domainSchemas, type Domain } from '../data/domains';
import { allQuestions } from '../data/index';
import { parseSchemaSync } from '../lib/schemaParser';
import { Link } from './SiteHeader';
import domainHrImg from '../assets/images/domain-hr.webp';
import domainRetailImg from '../assets/images/domain-retail.webp';
import domainCampusImg from '../assets/images/domain-campus.webp';

interface DomainMeta {
  id: Domain;
  name: string;
  tagline: string;
  sampleSql: string;
  sampleQuestionId: string;
}

const DOMAINS: DomainMeta[] = [
  {
    id: 'company_hr',
    name: 'Company HR',
    tagline: 'Employees, departments, salaries, managers, and project allocations.',
    sampleSql: 'SELECT department, ROUND(AVG(salary), 0) AS avg_salary\nFROM employees\nGROUP BY department;',
    sampleQuestionId: 'i006',
  },
  {
    id: 'retail',
    name: 'Retail',
    tagline: 'Customers, product catalogs, orders, line items, and suppliers.',
    sampleSql: 'SELECT category, COUNT(*) AS items, SUM(stock) AS total_stock\nFROM products\nGROUP BY category;',
    sampleQuestionId: 'b003',
  },
  {
    id: 'campus',
    name: 'Campus',
    tagline: 'Students, courses, enrollments, grades, and instructors.',
    sampleSql: 'SELECT department, COUNT(*) AS course_count\nFROM courses\nGROUP BY department;',
    sampleQuestionId: 'b005',
  },
];

export function DomainShowcase() {
  const [activeDomain, setActiveDomain] = useState<Domain>('company_hr');
  const [activeTableIdx, setActiveTableIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  const tablesByDomain = useMemo(() => {
    return {
      company_hr: parseSchemaSync(domainSchemas.company_hr.schemaSQL, domainSchemas.company_hr.seedSQL),
      retail: parseSchemaSync(domainSchemas.retail.schemaSQL, domainSchemas.retail.seedSQL),
      campus: parseSchemaSync(domainSchemas.campus.schemaSQL, domainSchemas.campus.seedSQL),
    };
  }, []);

  const questionCounts = useMemo(() => {
    const counts: Record<Domain, number> = { company_hr: 0, retail: 0, campus: 0 };
    for (const q of allQuestions) counts[q.domain] = (counts[q.domain] ?? 0) + 1;
    return counts;
  }, []);

  const selectedMeta = DOMAINS.find((d) => d.id === activeDomain) ?? DOMAINS[0];
  const tables = tablesByDomain[activeDomain];
  const activeTable = tables[activeTableIdx] ?? tables[0];

  const onSelectDomain = (id: Domain) => {
    setActiveDomain(id);
    setActiveTableIdx(0);
  };

  return (
    <section className="lp-wrap lp-domains" aria-labelledby="domains-heading">
      <div className="lp-domains-head">
        <div>
          <span className="lp-eyebrow">Interactive Schema Explorer</span>
          <h2 id="domains-heading">Three realistic databases to master</h2>
        </div>
        <p>Click any database below to inspect its tables, columns, and primary keys before you write a single query.</p>
      </div>

      <div className="lp-domain-cards" role="tablist" aria-label="Practice databases">
        {DOMAINS.map((d) => {
          const isSelected = d.id === activeDomain;
          return (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`lp-domain-card ${isSelected ? 'active' : ''}`}
              onClick={() => onSelectDomain(d.id)}
            >
              <div className="lp-domain-art">
                {d.id === 'company_hr' ? (
                  <img src={domainHrImg} alt="" loading="lazy" />
                ) : d.id === 'retail' ? (
                  <img src={domainRetailImg} alt="" loading="lazy" />
                ) : (
                  <img src={domainCampusImg} alt="" loading="lazy" />
                )}
              </div>
              <div className="lp-domain-body">
                <div className="lp-domain-title-row">
                  <h3>{d.name}</h3>
                  <span className="lp-domain-count">{questionCounts[d.id]} questions</span>
                </div>
                <p>{d.tagline}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="lp-domain-inspector" role="tabpanel">
        <div className="lp-inspector-left">
          <div className="lp-inspector-head">
            <span className="lp-inspector-badge">
              <Database size={14} /> {selectedMeta.name} Schema
            </span>
            <span className="lp-inspector-sub">{tables.length} tables</span>
          </div>

          <div className="lp-inspector-tables">
            {tables.map((t, idx) => (
              <button
                key={t.tableName}
                type="button"
                className={`lp-inspector-table-btn ${idx === activeTableIdx ? 'active' : ''}`}
                onClick={() => setActiveTableIdx(idx)}
              >
                <Table2 size={14} />
                <span>{t.tableName}</span>
                <em>{t.columns.length}</em>
              </button>
            ))}
          </div>

          {activeTable && (
            <div className="lp-inspector-cols">
              {activeTable.columns.map((col) => (
                <div key={col.name} className="lp-inspector-col">
                  <span className="lp-col-name">
                    {col.isPk && <KeyRound size={12} className="lp-pk-icon" aria-label="Primary key" />}
                    {col.name}
                  </span>
                  <span className="lp-col-type">{col.type}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lp-inspector-right">
          <div className="lp-inspector-code-head">
            <span className="lp-inspector-code-label">Sample {selectedMeta.name} query</span>
            <button
              type="button"
              className="lp-copy-btn"
              onClick={() => {
                navigator.clipboard?.writeText(selectedMeta.sampleSql).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
            >
              {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
            </button>
          </div>
          <pre className="lp-inspector-code"><code>{selectedMeta.sampleSql}</code></pre>
          <div className="lp-inspector-actions">
            <Link to={`/questions?domain=${selectedMeta.id}`} className="lp-btn lp-btn-gold">
              Browse {selectedMeta.name} questions <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
