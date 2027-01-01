import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import './index.css';
import { useAuth } from './auth/AuthContext';
import { LoginView } from './auth/LoginView';
import { NewYearCelebration } from './components/NewYearCelebration';
import { navigate, usePath } from './landing/nav';
import { clearPending, savePending } from './landing/pendingQuery';

// A tab opened before a new version went live asks for files that are gone.
// Reload once to pick up the new version instead of showing a blank page.
function orReload<T>(load: () => Promise<T>): () => Promise<T> {
  return () => load().catch((err) => {
    const last = Number(sessionStorage.getItem('sqlquest-reloaded') ?? 0);
    if (Math.abs(Date.now() - last) < 60_000) throw err;
    sessionStorage.setItem('sqlquest-reloaded', String(Date.now()));
    window.location.reload();
    return new Promise<T>(() => {});
  });
}

// Visitors don't download the student app until they head for the login.
const loadStudentApp = () => import('./App').then((m) => ({ default: m.StudentApp }));
const StudentApp = lazy(orReload(loadStudentApp));
const PublicSite = lazy(orReload(() => import('./landing/PublicSite')));

// Teacher-only code: students never download it.
const MamDashboard = lazy(orReload(() => import('./mam/MamDashboard').then((m) => ({ default: m.MamDashboard }))));

function FullLoader({ label, onEscape }: { label: string; onEscape?: () => void }) {
  return (
    <div className="welcome-screen" style={{ flexDirection: 'column', gap: 16 }}>
      <div className="loading-spinner" />
      <p className="text-muted">{label}</p>
      {onEscape && (
        <button className="btn btn-ghost btn-sm" onClick={onEscape} style={{ marginTop: 12 }}>
          Taking too long? Reset Session / Sign Out
        </button>
      )}
    </div>
  );
}

export default function AppShell() {
  const { session, profile, initializing, signOut } = useAuth();
  const [timeoutReached, setTimeoutReached] = useState(false);

  const path = usePath();
  const uid = session?.user?.id ?? null;
  const role = profile?.role;
  const hadSession = useRef(false);

  // Signing out, or a login that ends mid-session, goes straight to the login
  // page (as it always did), not to the landing page.
  useEffect(() => {
    if (uid) hadSession.current = true;
    else if (hadSession.current) { hadSession.current = false; navigate('/login', true); }
  }, [uid]);

  // Signed in: a /questions/<id> link opens that question; then the address is "/".
  useEffect(() => {
    if (!uid || !role || path === '/' || path === '/privacy') return;
    if (role === 'student' && path.startsWith('/questions/')) {
      savePending({ questionId: path.slice('/questions/'.length), sql: '', title: '' });
    }
    navigate('/', true);
  }, [uid, role, path]);
  useEffect(() => { if (role === 'mam') clearPending(); }, [role]);
  useEffect(() => { if (uid) document.title = 'SQLQuestByKP'; }, [uid]);

  const onLogin = path.startsWith('/login');
  useEffect(() => { if (onLogin) loadStudentApp().catch(() => {}); }, [onLogin]);

  useEffect(() => {
    if (initializing || (session && !profile)) {
      const timer = setTimeout(() => setTimeoutReached(true), 4000);
      return () => clearTimeout(timer);
    } else {
      setTimeoutReached(false);
    }
  }, [initializing, session, profile]);

  // Open to everyone, logged in or not.
  if (path === '/privacy') {
    return <Suspense fallback={<FullLoader label="Loading…" />}><PublicSite path={path} /></Suspense>;
  }

  if (initializing) {
    return (
      <FullLoader
        label="Loading SQLQuestByKP…"
        onEscape={timeoutReached ? signOut : undefined}
      />
    );
  }

  if (!session) {
    return onLogin
      ? <LoginView path={path} />
      : <Suspense fallback={<FullLoader label="Loading SQLQuestByKP…" />}><PublicSite path={path} /></Suspense>;
  }

  if (!profile) {
    return (
      <FullLoader
        label="Loading your profile…"
        onEscape={signOut}
      />
    );
  }

  if (profile.role === 'mam') {
    return (
      <Suspense fallback={<FullLoader label="Loading Teacher Dashboard…" />}>
        <MamDashboard />
      </Suspense>
    );
  }

  return (
    <>
      <Suspense fallback={<FullLoader label="Loading your practice…" />}>
        <StudentApp />
      </Suspense>
      <NewYearCelebration userId={profile.id} name={profile.full_name} />
    </>
  );
}
