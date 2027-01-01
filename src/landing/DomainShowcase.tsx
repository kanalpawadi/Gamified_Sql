import { useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Database, KeyRound, Table2 } from 'lucide-react';
import { domainSchemas, type Domain } from '../data/domains';
import { allQuestions } from '../data/index';
import { parseSchemaSync } from '../lib/schemaParser';
import { Link } from './SiteHeader';
import domainHrImg from '../assets/images/domain-hr.webp';
import domainCampusImg from '../assets/images/domain-campus.webp';

function RetailIllustration() {
  return (
    <svg viewBox="0 0 360 240" className="lp-domain-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ret-navy" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2B3A67" />
          <stop offset="100%" stopColor="#1B2647" />
        </linearGradient>
        <filter id="ret-shadow" x="-10%" y="-10%" width="125%" height="130%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1F1B16" floodOpacity="0.09" />
        </filter>
      </defs>
      <rect width="360" height="240" fill="#FAF6EF" />
      {/* Subtle connector lines matching domain-hr */}
      <path d="M180 156v24M180 168H92v18M180 168h88v18" stroke="#9AA3B8" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <path d="M254 58h34v22" stroke="#C9A227" strokeWidth="1.6" fill="none" strokeDasharray="3 3" />

      {/* Main storefront & order card */}
      <g filter="url(#ret-shadow)">
        <rect x="92" y="28" width="176" height="128" rx="14" fill="#FFFFFF" stroke="#D5DCE8" strokeWidth="1.5" />
        <path d="M92 42a14 14 0 0 1 14-14h148a14 14 0 0 1 14 14v28H92V42z" fill="url(#ret-navy)" />
        {/* Awning scallops */}
        <circle cx="114" cy="70" r="10" fill="#C9A227" />
        <circle cx="136" cy="70" r="10" fill="#FAF6EF" />
        <circle cx="158" cy="70" r="10" fill="#C9A227" />
        <circle cx="180" cy="70" r="10" fill="#FAF6EF" />
        <circle cx="202" cy="70" r="10" fill="#C9A227" />
        <circle cx="224" cy="70" r="10" fill="#FAF6EF" />
        <circle cx="246" cy="70" r="10" fill="#C9A227" />
        {/* Header pills */}
        <rect x="114" y="42" width="64" height="8" rx="4" fill="#F3D77A" />
        <rect x="186" y="42" width="58" height="8" rx="4" fill="#FFFFFF" fillOpacity="0.35" />
        {/* Order table lines */}
        <rect x="110" y="94" width="84" height="9" rx="4.5" fill="#2B3A67" fillOpacity="0.85" />
        <rect x="206" y="94" width="44" height="9" rx="4.5" fill="#C9A227" />
        <rect x="110" y="113" width="104" height="7" rx="3.5" fill="#CBD2E1" />
        <rect x="110" y="128" width="78" height="7" rx="3.5" fill="#CBD2E1" />
        <rect x="220" y="113" width="30" height="22" rx="6" fill="#3E7A4C" fillOpacity="0.16" />
        <circle cx="235" cy="124" r="5" fill="#3E7A4C" />
      </g>

      {/* Bottom left: Order parcel card */}
      <g filter="url(#ret-shadow)">
        <rect x="34" y="142" width="84" height="72" rx="12" fill="#FFFFFF" stroke="#D5DCE8" strokeWidth="1.5" />
        <rect x="54" y="156" width="44" height="32" rx="6" fill="#C9A227" />
        <path d="M54 168h44M76 156v32" stroke="#FAF6EF" strokeWidth="2.5" />
        <rect x="48" y="198" width="56" height="6" rx="3" fill="#CBD2E1" />
      </g>

      {/* Bottom right: Revenue analytics card */}
      <g filter="url(#ret-shadow)">
        <rect x="236" y="142" width="90" height="72" rx="12" fill="#FFFFFF" stroke="#D5DCE8" strokeWidth="1.5" />
        <rect x="252" y="176" width="12" height="22" rx="3" fill="#2B3A67" />
        <rect x="270" y="164" width="12" height="34" rx="3" fill="#D65A4A" />
        <rect x="288" y="156" width="12" height="42" rx="3" fill="#C9A227" />
      </g>

      {/* Top right golden badge */}
      <g filter="url(#ret-shadow)">
        <circle cx="304" cy="60" r="20" fill="#FFFFFF" stroke="#C9A227" strokeWidth="2" />
        <path d="M296 56h12l4 4-6 6-10-10z" fill="#C9A227" />
        <circle cx="299" cy="59" r="1.8" fill="#FFFFFF" />
      </g>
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
                  <img src={domainHrImg} alt="Company HR database illustration" loading="lazy" />
                ) : d.id === 'retail' ? (
                  <RetailIllustration />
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
