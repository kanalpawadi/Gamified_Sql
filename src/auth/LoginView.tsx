import { useEffect, useState } from 'react';
import type { FormEvent, InputHTMLAttributes } from 'react';
import { useAuth } from './AuthContext';
import { isGoogleEnabled } from '../lib/supabaseClient';
import { CLASS_SECTIONS } from '../data/sections';
import { Link } from '../landing/SiteHeader';
import { navigate } from '../landing/nav';
import { readPending } from '../landing/pendingQuery';
import heroSqlStudioImg from '../assets/images/hero-sql-studio.webp';
import '../landing/landing.css';

type Mode = 'login' | 'signup' | 'mam';
type MamAction = 'login' | 'signup' | 'upgrade';

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#4285F4" d="M45 24.5c0-1.6-.1-2.700-.4-4H24v7.400h12c-.2 2-1.500 4.900-4.400 6.900l6.800 5.200C42.500 36.300 45 31 45 24.500z" />
      <path fill="#34A853" d="M24 46c5.900 0 10.900-1.900 14.500-5.300l-6.900-5.300c-1.800 1.300-4.300 2.200-7.600 2.200-5.800 0-10.700-3.800-12.500-9.100l-7 5.400C8.100 41.100 15.400 46 24 46z" />
      <path fill="#FBBC05" d="M11.500 28.500c-.5-1.400-.7-2.900-.7-4.500s.3-3.100.7-4.500l-7.100-5.5C2.900 17 2 20.400 2 24s.9 7 2.400 10z" />
      <path fill="#EA4335" d="M24 10.400c4.100 0 6.900 1.800 8.500 3.300l6.200-6C34.900 4.100 29.900 2 24 2 15.400 2 8.100 6.900 4.400 14l7.100 5.500c1.800-5.300 6.700-9.100 12.500-9.100z" />
    </svg>
  );
}

export function LoginView({ path }: { path: string }) {
  const { signInWithPrn, signInWithGoogle, googleError, signUpStudent, signUpMam, upgradeToMam, busy } = useAuth();
  const mode: Mode = path === '/login/teacher' ? 'mam' : path === '/login/new' ? 'signup' : 'login';
  const [mamAction, setMamAction] = useState<MamAction>('login');
  const [error, setError] = useState<string | null>(googleError);
  const [google, setGoogle] = useState(false);
  const [pending] = useState(readPending);
  const typed = pending?.sql.trim() ? pending : null;

  // form fields
  const [prn, setPrn] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [classSection, setClassSection] = useState('');
  const [code, setCode] = useState('');

  useEffect(() => {
    document.title = 'Log in | SQLQuestByKP';
    let active = true;
    isGoogleEnabled().then((on) => { if (active) setGoogle(on); });
    return () => { active = false; };
  }, []);

  const go = (to: string) => { setMamAction('login'); setError(null); navigate(to); };

  const onGoogle = async () => {
    setError(null);
    const res = await signInWithGoogle();
    if (res.error) setError(res.error);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    let res;
    if (mode === 'login' || (mode === 'mam' && mamAction === 'login')) {
      res = await signInWithPrn(prn, password);
    } else if (mode === 'signup') {
      if (!fullName.trim()) { setError('Please enter your full name.'); return; }
      res = await signUpStudent({ prn, password, fullName, classSection });
    } else if (mamAction === 'upgrade') {
      res = await upgradeToMam({ prn, password, code });
    } else {
      if (!fullName.trim()) { setError('Please enter your full name.'); return; }
      res = await signUpMam({ prn, password, fullName, code });
    }
    if (res?.error) setError(res.error);
    // On success, AppShell re-routes automatically via auth state change.
  };

  const signingIn = mode === 'login' || (mode === 'mam' && mamAction === 'login');

  const field = (label: string, value: string, setter: (v: string) => void, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label>
      {label}
      <input value={value} onChange={(e) => setter(e.target.value)} {...props} />
    </label>
  );

  const title =
    mode === 'mam' ? (mamAction === 'login' ? 'Teacher login' : mamAction === 'signup' ? 'Register as a teacher' : 'Upgrade to teacher')
    : mode === 'signup' ? 'Create a free account'
    : typed ? 'Log in to run your query' : 'Log in';

  const submitLabel = busy ? 'Please wait…'
    : mode === 'login' ? (typed ? 'Log in and run' : 'Log in')
    : mode === 'signup' ? 'Create student account'
    : mamAction === 'login' ? 'Log in' : mamAction === 'upgrade' ? 'Upgrade to teacher' : 'Create teacher account';

  return (
    <div className="lp-login">
      <main className="lp-login-main">
        <div className="lp-login-box">
          <Link to={pending ? `/questions/${pending.questionId}` : '/'} className="lp-home">
            {pending ? 'Back to the question' : 'SQLQuestByKP home'}
          </Link>
          <h1>{title}</h1>

          {error && <div className="lp-alert" role="alert">{error}</div>}

          {google && mode !== 'mam' && (
            <>
              <button type="button" className="lp-btn lp-btn-white" onClick={onGoogle} disabled={busy}>
                <GoogleIcon /> Continue with Google
              </button>
              <div className="lp-or">{mode === 'signup' ? 'or, for college students' : 'or'}</div>
            </>
          )}

          <form onSubmit={onSubmit}>
            {(mode === 'signup' || (mode === 'mam' && mamAction === 'signup')) && field('Full name', fullName, setFullName, {
              placeholder: mode === 'mam' ? 'e.g. Prof. K. Patil' : 'e.g. Aditi Sharma', autoComplete: 'name', required: true,
            })}
            <div className="lp-pair">
              {field(mode === 'mam' ? 'Teacher login ID' : 'PRN', prn, setPrn, {
                placeholder: mode === 'mam' ? 'e.g. mam.kpatil' : 'e.g. 24uad025', autoComplete: 'username', autoCapitalize: 'none', required: true,
              })}
              {mode === 'signup' && (
                <label>
                  Class section
                  <select value={classSection} onChange={(e) => setClassSection(e.target.value)} required>
                    <option value="">Select your section…</option>
                    {CLASS_SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </label>
              )}
              {field('Password', password, setPassword, {
                type: 'password',
                placeholder: signingIn ? '' : 'At least 6 characters',
                autoComplete: signingIn ? 'current-password' : 'new-password',
                required: true,
              })}
            </div>
            {mode === 'mam' && mamAction !== 'login' && field('Invite code', code, setCode, { placeholder: 'Provided by admin', required: true })}
            <button type="submit" className="lp-btn lp-btn-primary" disabled={busy}>{submitLabel}</button>
          </form>

          {mode === 'login' && (
            <>
              <p><strong>College students:</strong> use your PRN and password. Forgot it? Ask your teacher to reset it.</p>
              <div className="lp-login-links">
                <button type="button" className="lp-link" onClick={() => go('/login/new')}>Create a free account</button>
                <button type="button" className="lp-link" onClick={() => go('/login/teacher')}>Teacher login</button>
              </div>
            </>
          )}
          {mode === 'signup' && (
            <>
              <p>You can practise straight away. Labs and tests open after your teacher approves you.</p>
              <div className="lp-login-links">
                <span>Already have an account?</span>
                <button type="button" className="lp-link" onClick={() => go('/login')}>Log in</button>
              </div>
            </>
          )}
          {mode === 'mam' && (
            <div className="lp-login-links">
              {mamAction !== 'login' && <button type="button" className="lp-link" onClick={() => { setMamAction('login'); setError(null); }}>Teacher login</button>}
              {mamAction !== 'signup' && <button type="button" className="lp-link" onClick={() => { setMamAction('signup'); setError(null); }}>Register with an invite code</button>}
              {mamAction !== 'upgrade' && <button type="button" className="lp-link" onClick={() => { setMamAction('upgrade'); setError(null); }}>Upgrade my account</button>}
              <button type="button" className="lp-link" onClick={() => go('/login')}>Student login</button>
            </div>
          )}
        </div>
      </main>
      <aside className="lp-login-side">
        {typed ? (
          <>
            <span className="lp-side-note">Your query is saved</span>
            <h2>{typed.title}</h2>
            <pre>{typed.sql}</pre>
          </>
        ) : (
          <>
            <div className="lp-login-art">
              <img src={heroSqlStudioImg} alt="SQLQuestByKP interactive SQL studio" />
            </div>
            <h2>Learn SQL by writing SQL.</h2>
            <p>Your solved questions, XP streaks, badges and PDF certificates are saved to your account.</p>
          </>
        )}
      </aside>
    </div>
  );
}
