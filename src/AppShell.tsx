import { lazy, Suspense, useEffect, useState } from 'react';
import './index.css';
import { useAuth } from './auth/AuthContext';
import { LoginView } from './auth/LoginView';
import { StudentApp } from './App';
import { NewYearCelebration } from './components/NewYearCelebration';

// Teacher-only code: students never download it.
const MamDashboard = lazy(() => import('./mam/MamDashboard').then((m) => ({ default: m.MamDashboard })));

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

  useEffect(() => {
    if (initializing || (session && !profile)) {
      const timer = setTimeout(() => setTimeoutReached(true), 4000);
      return () => clearTimeout(timer);
    } else {
      setTimeoutReached(false);
    }
  }, [initializing, session, profile]);

  if (initializing) {
    return (
      <FullLoader
        label="Loading SQLQuestByKP…"
        onEscape={timeoutReached ? signOut : undefined}
      />
    );
  }

  if (!session) return <LoginView />;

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
      <StudentApp />
      <NewYearCelebration userId={profile.id} name={profile.full_name} />
    </>
  );
}
