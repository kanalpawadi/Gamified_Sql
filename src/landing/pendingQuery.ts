// The query a visitor typed before logging in. Kept for this tab only, so it
// survives the trip to Google and back. The key must not start with
// "sqlquest_": StudentApp clears those when a different user signs in.
const KEY = 'sqlquest-pending';
const MAX_AGE_MS = 30 * 60_000;

export interface PendingQuery { questionId: string; sql: string; title: string }

export function savePending(p: PendingQuery) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...p, at: Date.now() })); } catch { /* storage blocked */ }
}

export function readPending(): PendingQuery | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (!p || typeof p.questionId !== 'string' || typeof p.sql !== 'string') return null;
    if (Math.abs(Date.now() - p.at) > MAX_AGE_MS) { clearPending(); return null; }
    return p;
  } catch { return null; }
}

export function clearPending() {
  try { sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
}
