// Student header bell: messages from Mam, plus turning on phone/PC notifications.
// The pop-up card appears only when the app opens, never in the middle of a test;
// messages that arrive later just raise the number on the bell.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  disablePush, enablePush, getMyNotifications, getPushState, markNotificationsSeen,
} from './notifyApi';
import type { AppNotification, PushState } from './notifyApi';
import { Icon } from '../components/Icon';

const REFRESH_MS = 5 * 60_000;
const ASK_AGAIN_MS = 14 * 86_400_000;
const ASK_KEY = 'sqlquest-push-asked';

function timeAgo(iso: string): string {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  const days = Math.floor(min / (24 * 60));
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

function askedRecently(): boolean {
  try { return Date.now() - Number(localStorage.getItem(ASK_KEY) ?? 0) < ASK_AGAIN_MS; } catch { return true; }
}

export function NotificationBell({ userId }: { userId: string }) {
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [top, setTop] = useState(68); // just under the header, which is taller on phones
  const [card, setCard] = useState<AppNotification | 'ask' | null>(null);
  const [push, setPush] = useState<PushState>('unavailable');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    const res = await getMyNotifications(userId);
    if (res) { setItems(res.items); setSeenAt(res.seenAt); }
    return res;
  }, [userId]);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await load();
      if (!active || !res) return;
      const state = await getPushState();
      if (!active) return;
      setPush(state);
      const newest = res.items[0];
      if (newest && (!res.seenAt || new Date(newest.created_at) > new Date(res.seenAt))) setCard(newest);
      else if (state === 'off' && !askedRecently()) setCard('ask');
    })();
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
    return () => { active = false; window.clearInterval(timer); };
  }, [load]);

  const unseen = (items ?? []).filter((n) => !seenAt || new Date(n.created_at) > new Date(seenAt));
  const isNew = (n: AppNotification) => unseen.includes(n);

  const close = useCallback(() => {
    setOpen(false);
    if (items?.length) setSeenAt(items[0].created_at); // clears the "new" marks
  }, [items]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !bellRef.current?.contains(t)) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);

  if (!items) return null; // migration 0013 not applied, or offline

  const showPanel = () => {
    const header = bellRef.current?.closest('header')?.getBoundingClientRect().bottom ?? 60;
    setTop(Math.max(header, 0) + 8);
    setOpen(true);
  };
  const openPanel = () => {
    setCard(null);
    showPanel();
    if (unseen.length) markNotificationsSeen();
  };
  const dismissCard = () => {
    if (card === 'ask') { try { localStorage.setItem(ASK_KEY, String(Date.now())); } catch { /* ignore */ } }
    else if (items.length) { markNotificationsSeen(); setSeenAt(items[0].created_at); }
    setCard(null);
  };
  const turnOn = async () => {
    setBusy(true); setError(null);
    const res = await enablePush();
    setBusy(false);
    setPush(res.state);
    if (res.error) setError(`Could not turn on notifications: ${res.error}`);
    if (card === 'ask') {
      dismissCard();
      if (res.state !== 'on') showPanel(); // the panel explains what happened
    }
  };
  const turnOff = async () => { setBusy(true); await disablePush(); setBusy(false); setPush('off'); };

  return (
    <>
      <button
        ref={bellRef}
        className="btn btn-ghost-inv btn-sm nt-bell"
        onClick={() => (open ? close() : openPanel())}
        aria-expanded={open}
        aria-label={unseen.length ? `Notifications, ${unseen.length} new` : 'Notifications'}
      >
        <Icon name="bell" />{unseen.length > 0 && <span className="nt-count" aria-hidden>{unseen.length > 9 ? '9+' : unseen.length}</span>}
      </button>

      {open && createPortal(
        <div ref={panelRef} className="nt-panel" style={{ top, maxHeight: `calc(100vh - ${top + 16}px)` }} role="dialog" aria-label="Notifications">
          <div className="nt-panel-head">Notifications</div>
          <div className="nt-list">
            {items.length === 0 && <p className="nt-empty">No messages yet. New ones from your teacher will appear here.</p>}
            {items.map((n) => (
              <div key={n.id} className={`nt-item ${isNew(n) ? 'nt-new' : ''}`}>
                <strong>{n.title}</strong>
                {n.body && <p>{n.body}</p>}
                <span className="nt-time">{timeAgo(n.created_at)}</span>
              </div>
            ))}
          </div>
          {push !== 'unavailable' && (
            <div className="nt-push">
              {push === 'on' && <><span>Notifications are on for this device.</span>
                <button className="btn btn-ghost btn-sm" onClick={turnOff} disabled={busy}>Turn off</button></>}
              {push === 'off' && <><span>Get these on this phone or PC too.</span>
                <button className="btn btn-gold btn-sm" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on'}</button></>}
              {push === 'blocked' && <span>Notifications are blocked for this site. Allow them in your browser’s site settings, then reload.</span>}
              {push === 'ios-install' && <span>To get these on your iPhone: tap Share, then “Add to Home Screen”, and open SQLQuest from there.</span>}
            </div>
          )}
          {error && <p className="nt-error" role="alert">{error}</p>}
        </div>,
        document.body,
      )}

      {card && !open && createPortal(
        <div className="nt-card" role="status">
          <div className="nt-card-text">
            <strong>{card === 'ask' ? 'Want a nudge now and then?' : card.title}</strong>
            {card === 'ask'
              ? <p>Get messages from your teacher on this device. Use your own phone or PC, not a lab computer.</p>
              : card.body && <p>{card.body}</p>}
          </div>
          <div className="nt-card-actions">
            {card === 'ask' && <button className="btn btn-gold btn-sm" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on'}</button>}
            <button className="btn btn-ghost btn-sm" onClick={dismissCard}>{card === 'ask' ? 'Not now' : 'Got it'}</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
