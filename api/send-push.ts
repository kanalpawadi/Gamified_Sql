// Vercel serverless function for phone/PC notifications.
//   GET  /api/send-push                     → { publicKey } (null when not set up)
//   POST /api/send-push { notificationId }  → pushes one saved message (Mam only)
//
// Security model (same as grade-internal-test.ts): no Supabase service-role key.
// We act with the CALLER's session, and the database functions only answer a
// teacher. VAPID_PRIVATE_KEY lives only here and is never sent to the browser.
import { createClient } from '@supabase/supabase-js';
import { getVapidHeaders, sendNotification } from 'web-push';

declare const process: { env: Record<string, string | undefined> };

export const maxDuration = 60;

const DEFAULT_SUPABASE_URL = 'https://vgbpqdnwrlfuzhmtaqij.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZnYnBxZG53cmxmdXpobXRhcWlqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NjM5MzYsImV4cCI6MjEwNDUzOTkzNn0.s0HceDJZ43gdUIbGw9xmmBrHVYtTvW-qtuGIe7nLHI0';

const PARALLEL = 50;
const SEND_TIMEOUT_MS = 8000;
const TTL_SECONDS = 24 * 60 * 60; // a phone that is off gets it within a day, or not at all

interface Sub { endpoint: string; p256dh: string; auth: string }

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** Addresses come from students' browsers, so only real push services are contacted. */
export function isPushService(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
    const h = u.hostname;
    return h === 'fcm.googleapis.com'
      || h.endsWith('.push.services.mozilla.com')
      || h.endsWith('.notify.windows.com')
      || h === 'web.push.apple.com' || h.endsWith('.push.apple.com');
  } catch { return false; }
}

export async function GET(): Promise<Response> {
  const ready = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY;
  return json(200, { publicKey: ready ? process.env.VAPID_PUBLIC_KEY!.trim() : null });
}

export async function POST(request: Request): Promise<Response> {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) {
    return json(503, { error: 'Phone notifications are not set up yet (VAPID keys are missing in Vercel).' });
  }

  const auth = request.headers.get('authorization') ?? '';
  if (!auth.toLowerCase().startsWith('bearer ')) return json(401, { error: 'Not signed in.' });

  let id: string | undefined;
  try { id = (await request.json())?.notificationId; } catch { /* ignore */ }
  if (!id || typeof id !== 'string') return json(400, { error: 'notificationId is required.' });

  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const vapidDetails = { subject: `https://${site || 'example.com'}`, publicKey, privateKey };
  // Check the keys before claiming, so a bad key does not use up the message.
  try {
    getVapidHeaders('https://fcm.googleapis.com', vapidDetails.subject, publicKey, privateKey, 'aes128gcm');
  } catch (e) {
    return json(500, { error: `The VAPID keys in Vercel are not valid: ${(e as Error).message}` });
  }

  const db = createClient(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY,
    { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } },
  );

  const { data: isMam, error: mamErr } = await db.rpc('is_mam');
  if (mamErr) return json(401, { error: 'Session invalid or expired. Please sign in again.' });
  if (isMam !== true) return json(403, { error: 'Only teachers can send notifications.' });

  const { data: claim, error: claimErr } = await db.rpc('claim_notification_push', { p_id: id });
  if (claimErr) return json(409, { error: claimErr.message });

  const payload = JSON.stringify({ id, title: claim.title, body: claim.body });
  const subs = claim.subscriptions as Sub[];
  const gone: string[] = [];
  let sent = 0;
  let failed = 0;

  const sendOne = async (s: Sub) => {
    if (!isPushService(s.endpoint)) { gone.push(s.endpoint); failed++; return; }
    try {
      await sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        { vapidDetails, TTL: TTL_SECONDS, urgency: 'normal', timeout: SEND_TIMEOUT_MS },
      );
      sent++;
    } catch (e) {
      failed++;
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.endpoint); // browser unsubscribed
    }
  };
  for (let i = 0; i < subs.length; i += PARALLEL) {
    await Promise.all(subs.slice(i, i + PARALLEL).map(sendOne));
  }

  const { error: finErr } = await db.rpc('finish_notification_push', {
    p_id: id, p_sent: sent, p_failed: failed, p_gone: gone,
  });
  if (finErr) console.error('finish_notification_push:', finErr.message);
  return json(200, { sent, failed });
}
