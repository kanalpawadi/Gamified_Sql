import { useMemo, useState } from 'react';
import { ArrowRight, Database, KeyRound, Table2 } from 'lucide-react';
import { domainSchemas, type Domain } from '../data/domains';
import { allQuestions } from '../data/index';
import { parseSchemaSync } from '../lib/schemaParser';
import { Link } from './SiteHeader';
import domainHrImg from '../assets/images/domain-hr.webp';

function RetailIllustration() {
  return (
    <svg viewBox="0 0 320 220" className="lp-domain-svg" aria-hidden="true">
      <rect width="320" height="220" rx="12" fill="#FAF6EF" />
      {/* Subtle grid */}
      <circle cx="268" cy="46" r="24" fill="#C9A227" fillOpacity="0.16" />
      <circle cx="52" cy="172" r="18" fill="#2B3A67" fillOpacity="0.08" />
      {/* Storefront / Order ledger card */}
      <rect x="64" y="34" width="192" height="128" rx="12" fill="#FFFFFF" stroke="#D9D0C1" strokeWidth="2" />
      <path d="M64 46a12 12 0 0 1 12-12h168a12 12 0 0 1 12 12v22H64V46z" fill="#2B3A67" />
      {/* Awning scallops */}
      <circle cx="88" cy="68" r="10" fill="#C9A227" />
      <circle cx="112" cy="68" r="10" fill="#FAF6EF" />
      <circle cx="136" cy="68" r="10" fill="#C9A227" />
      <circle cx="160" cy="68" r="10" fill="#FAF6EF" />
      <circle cx="184" cy="68" r="10" fill="#C9A227" />
      <circle cx="208" cy="68" r="10" fill="#FAF6EF" />
      <circle cx="232" cy="68" r="10" fill="#C9A227" />
      {/* Order rows */}
      <rect x="82" y="92" width="76" height="10" rx="5" fill="#2B3A67" fillOpacity="0.85" />
      <rect x="172" y="92" width="66" height="10" rx="5" fill="#C9A227" />
      <rect x="82" y="112" width="108" height="8" rx="4" fill="#CBD2E1" />
      <rect x="82" y="128" width="90" height="8" rx="4" fill="#CBD2E1" />
      <rect x="200" y="114" width="38" height="22" rx="6" fill="#3E7A4C" fillOpacity="0.16" />
      <circle cx="219" cy="125" r="5" fill="#3E7A4C" />
      {/* Floating parcel & tag */}
      <rect x="34" y="118" width="54" height="54" rx="10" fill="#FFFFFF" stroke="#D9D0C1" strokeWidth="2" />
      <rect x="46" y="132" width="30" height="24" rx="4" fill="#C9A227" />
      <path d="M46 141h30" stroke="#FAF6EF" strokeWidth="2.5" />
      <rect x="220" y="138" width="72" height="50" rx="10" fill="#FFFFFF" stroke="#D9D0C1" strokeWidth="2" />
      <rect x="234" y="164" width="10" height="14" rx="3" fill="#2B3A67" />
      <rect x="249" y="154" width="10" height="24" rx="3" fill="#D65A4A" />
      <rect x="264" y="148" width="10" height="30" rx="3" fill="#C9A227" />
    </svg>
  );
}

function CampusIllustration() {
  return (
    <svg viewBox="0 0 320 220" className="lp-domain-svg" aria-hidden="true">
      <rect width="320" height="220" rx="12" fill="#FAF6EF" />
      <circle cx="58" cy="48" r="22" fill="#3E7A4C" fillOpacity="0.14" />
      <circle cx="268" cy="166" r="24" fill="#C9A227" fillOpacity="0.16" />
      {/* University hall */}
      <polygon points="160,30 74,72 246,72" fill="#2B3A67" />
      <rect x="82" y="72" width="156" height="10" rx="3" fill="#C9A227" />
      <rect x="92" y="82" width="18" height="68" fill="#FFFFFF" stroke="#2B3A67" strokeWidth="2" />
      <rect x="130" y="82" width="18" height="68" fill="#FFFFFF" stroke="#2B3A67" strokeWidth="2" />
      <rect x="172" y="82" width="18" height="68" fill="#FFFFFF" stroke="#2B3A67" strokeWidth="2" />
      <rect x="210" y="82" width="18" height="68" fill="#FFFFFF" stroke="#2B3A67" strokeWidth="2" />
      <rect x="74" y="150" width="172" height="12" rx="4" fill="#2B3A67" />
      {/* Graduation cap badge */}
      <circle cx="256" cy="56" r="24" fill="#FFFFFF" stroke="#C9A227" strokeWidth="2" />
      <polygon points="256,43 238,52 256,61 274,52" fill="#2B3A67" />
      <rect x="247" y="57" width="18" height="8" rx="2" fill="#C9A227" />
      {/* Timetable card */}
      <rect x="34" y="128" width="84" height="58" rx="10" fill="#FFFFFF" stroke="#D9D0C1" strokeWidth="2" />
      <rect x="46" y="140" width="26" height="10" rx="4" fill="#3E7A4C" />
      <rect x="78" y="140" width="28" height="10" rx="4" fill="#C9A227" />
      <rect x="46" y="156" width="60" height="7" rx="3.5" fill="#CBD2E1" />
      <rect x="46" y="169" width="44" height="7" rx="3.5" fill="#CBD2E1" />
    </svg>
  );
}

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
                  <img src={domainHrImg} alt="Company HR database illustration" loading="lazy" />
                ) : d.id === 'retail' ? (
                  <RetailIllustration />
                ) : (
                  <CampusIllustration />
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
          <div className="lp-inspector-code-label">Sample {selectedMeta.name} query</div>
          <pre className="lp-inspector-code"><code>{selectedMeta.sampleSql}</code></pre>
          <div className="lp-inspector-actions">
            <Link to={`/questions?domain=${selectedMeta.id}`} className="lp-btn lp-btn-primary">
              Browse {selectedMeta.name} questions <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
