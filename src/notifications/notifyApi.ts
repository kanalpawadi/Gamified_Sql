// Notifications: reads for the student bell, sending for Mam, and turning phone/PC
// push on or off for this browser. Tables and functions: migration 0013.
import { supabase } from '../lib/supabaseClient';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  target_sections: string[];
  created_at: string;
  pushed_at: string | null;
  push_sent: number | null;
  push_failed: number | null;
}

const STUDENT_DAYS = 14;
const COLUMNS = 'id, title, body, target_sections, created_at, pushed_at, push_sent, push_failed';

// ── Student ────────────────────────────────────────────────────────────────

/** Recent messages for this student, or null if notifications are unavailable. */
export async function getMyNotifications(userId: string): Promise<{ items: AppNotification[]; seenAt: string | null } | null> {
  const since = new Date(Date.now() - STUDENT_DAYS * 86_400_000).toISOString();
  const [list, seen] = await Promise.all([
    supabase.from('notifications').select(COLUMNS).gte('created_at', since)
      .order('created_at', { ascending: false }).limit(20),
    supabase.from('notification_seen').select('seen_at').eq('user_id', userId).maybeSingle(),
  ]);
  if (list.error || seen.error) return null;
  return { items: list.data as AppNotification[], seenAt: seen.data?.seen_at ?? null };
}

export async function markNotificationsSeen(): Promise<void> {
  const { error } = await supabase.rpc('mark_notifications_seen');
  if (error) console.error('markNotificationsSeen:', error.message);
}

// ── Push on this browser ───────────────────────────────────────────────────

export type PushState =
  | 'unavailable'   // browser can't, or the server keys are not set
  | 'ios-install'   // iPhone/iPad: works only after "Add to Home Screen"
  | 'off' | 'on' | 'blocked';

let publicKeyPromise: Promise<string | null> | null = null;
function getPublicKey(): Promise<string | null> {
  publicKeyPromise ??= fetch('/api/send-push')
    .then((r) => (r.ok ? r.json() : null))
    .then((b) => (b?.publicKey as string) || null)
    .catch(() => null);
  return publicKeyPromise;
}

const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function saveSubscription(sub: PushSubscription): Promise<string | null> {
  const keys = sub.toJSON().keys ?? {};
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: sub.endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth,
  });
  return error?.message ?? null;
}

export async function getPushState(): Promise<PushState> {
  if (!(await getPublicKey())) return 'unavailable';
  if (!pushSupported()) {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'ios-install' : 'unavailable';
  }
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return 'off';
  // Keep the saved address current (and owned by whoever is signed in now).
  return (await saveSubscription(sub)) ? 'off' : 'on';
}

/** Must run from a click: browsers only show the Allow prompt then. */
export async function enablePush(): Promise<{ state: PushState; error?: string }> {
  try {
    const permission = await Notification.requestPermission();
    if (permission === 'denied') return { state: 'blocked' };
    if (permission !== 'granted') return { state: 'off' };
    const key = await getPublicKey();
    if (!key) return { state: 'unavailable' };
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    const reg = await navigator.serviceWorker.ready;
    // Start clean, so an address made with an older key is never kept.
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const error = await saveSubscription(sub);
    if (error) { await sub.unsubscribe(); return { state: 'off', error }; }
    return { state: 'on' };
  } catch (e) {
    return { state: 'off', error: (e as Error).message };
  }
}

export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}

// ── Mam ────────────────────────────────────────────────────────────────────

export async function listSentNotifications(): Promise<{ items: AppNotification[]; error?: string }> {
  const { data, error } = await supabase.from('notifications').select(COLUMNS)
    .order('created_at', { ascending: false }).limit(50);
  return { items: (data ?? []) as AppNotification[], error: error?.message };
}

export interface Reach { students: number; push_students: number; devices: number }

export async function getReach(sections: string[]): Promise<Reach | null> {
  const { data, error } = await supabase.rpc('notification_reach', { p_sections: sections });
  return error ? null : (data as Reach);
}

/** Saves the message (every student sees it in the app), then pushes it to phones. */
export async function sendNotification(
  msg: { title: string; body: string; sections: string[] },
): Promise<{ error?: string; sent?: number; failed?: number; pushError?: string }> {
  const { data, error } = await supabase.from('notifications')
    .insert({ title: msg.title, body: msg.body, target_sections: msg.sections })
    .select('id').single();
  if (error) return { error: error.message };
  try {
    const { data: s } = await supabase.auth.getSession();
    const res = await fetch('/api/send-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session?.access_token ?? ''}` },
      body: JSON.stringify({ notificationId: data.id }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return { pushError: out.error ?? `HTTP ${res.status}` };
    return { sent: out.sent, failed: out.failed };
  } catch (e) {
    return { pushError: (e as Error).message };
  }
}

export async function deleteNotification(id: string): Promise<string | null> {
  const { error } = await supabase.from('notifications').delete().eq('id', id);
  return error?.message ?? null;
}
