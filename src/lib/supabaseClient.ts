import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://vgbpqdnwrlfuzhmtaqij.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZnYnBxZG53cmxmdXpobXRhcWlqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NjM5MzYsImV4cCI6MjEwNDUzOTkzNn0.s0HceDJZ43gdUIbGw9xmmBrHVYtTvW-qtuGIe7nLHI0';

const url = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

// Lab PCs whose clock is behind never renew the login on their own: the client
// thinks the token is fresh, the server answers 401 "JWT expired", and every
// request (profile, saves…) fails. On that answer, renew the session once
// (renewal ignores the PC clock) and replay the request with the new token.
let renewing: Promise<string | null> | null = null;
function renewAccessToken(): Promise<string | null> {
  renewing ??= supabase.auth.refreshSession()
    .then(({ data }) => data.session?.access_token ?? null)
    .catch(() => null)
    .finally(() => { setTimeout(() => { renewing = null; }, 0); });
  return renewing;
}

const fetchWithRenew: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (res.status !== 401 || target.includes('/auth/v1/')) return res;
  const body = await res.clone().text().catch(() => '');
  if (!/jwt expired|PGRST301|PGRST303/i.test(body)) return res;
  const token = await renewAccessToken();
  if (!token) return res;
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(input, { ...init, headers });
};

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,   // the Google return is handled in AuthContext
    flowType: 'pkce',            // Google: tokens never appear in the address bar
  },
  global: { fetch: fetchWithRenew },
});

let googleCheck: Promise<boolean> | null = null;
/** Is Google login switched on in Supabase? The button stays hidden until it is. */
export function isGoogleEnabled(): Promise<boolean> {
  googleCheck ??= fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } })
    .then((r) => r.json())
    .then((s) => s?.external?.google === true)
    .catch(() => { googleCheck = null; return false; });
  return googleCheck;
}

// PRN → synthetic email. Supabase Auth is keyed on email, so we derive a stable
// internal address from the PRN. PRNs are normalised (trimmed + lower-cased).
export const PRN_EMAIL_DOMAIN = 'sqlquest.local';

export function prnToEmail(prn: string): string {
  return `${normalizePrn(prn)}@${PRN_EMAIL_DOMAIN}`;
}

export function normalizePrn(prn: string): string {
  return prn.trim().toLowerCase();
}
