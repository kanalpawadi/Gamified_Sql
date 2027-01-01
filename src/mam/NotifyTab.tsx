// Mam's Notify tab: write one message, send it to all students or some sections.
import { useCallback, useEffect, useState } from 'react';
import { CLASS_SECTIONS } from '../data/sections';
import { deleteNotification, getReach, listSentNotifications, sendNotification } from '../notifications/notifyApi';
import type { AppNotification, Reach } from '../notifications/notifyApi';
import { Icon } from '../components/Icon';

const TITLE_MAX = 80;
const BODY_MAX = 300;

const IDEAS: { title: string; body: string }[] = [
  { title: '🎆 New year, new queries!', body: 'Your 2026 bugs are forgiven. Come write a fresh SELECT.' },
  { title: '🍕 Your query is getting cold', body: 'One question is waiting for you. Serve it hot!' },
  { title: '💔 We need to talk…', body: 'You haven’t JOINed us in days. Was it something we said?' },
  { title: '😴 0 rows returned', body: 'SELECT * FROM you WHERE active = true; Want to fix this?' },
  { title: '🔥 Your streak is hungry', body: 'Feed it one query today.' },
  { title: '🧪 New lab is live', body: 'Fresh tables, zero spoilers. Open Labs and give it a try.' },
  { title: '📝 Test tomorrow', body: 'Revise your JOINs tonight. Future you will say thanks.' },
];

export function NotifyTab() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sections, setSections] = useState<string[]>([]);
  const [reach, setReach] = useState<Reach | null>(null);
  const [sent, setSent] = useState<AppNotification[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await listSentNotifications();
    setSent(res.items);
    setLoadError(res.error ?? null);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    let active = true;
    getReach(sections).then((r) => { if (active) setReach(r); });
    return () => { active = false; };
  }, [sections]);

  const audience = sections.length ? sections.join(', ') : 'all sections';
  const toggle = (sec: string) =>
    setSections((s) => (s.includes(sec) ? s.filter((x) => x !== sec) : [...s, sec]));

  const send = async () => {
    const t = title.trim();
    const b = body.trim();
    if (!t) { setMessage({ type: 'error', text: 'Write a title first.' }); return; }
    const who = reach ? `${reach.students} student${reach.students === 1 ? '' : 's'} (${audience})` : audience;
    if (!confirm(`Send this to ${who}?\n\n${t}${b ? `\n${b}` : ''}\n\nA phone notification cannot be taken back.`)) return;
    setSending(true); setMessage(null);
    const res = await sendNotification({ title: t, body: b, sections });
    setSending(false);
    if (res.error) { setMessage({ type: 'error', text: `Not sent: ${res.error}` }); return; }
    setTitle(''); setBody('');
    setMessage(res.pushError
      ? { type: 'error', text: `Students will see it in the app, but phone notifications were not sent: ${res.pushError}` }
      : { type: 'ok', text: `Sent. Students will see it in the app. Phone notifications: sent to ${res.sent} device${res.sent === 1 ? '' : 's'}${res.failed ? `, ${res.failed} failed` : ''}.` });
    load();
  };

  return (
    <div className="mam-wrap">
      <div className="mam-head">
        <div>
          <h2>Notify students</h2>
          <p className="text-xs text-muted" style={{ marginTop: 2 }}>
            Every student sees the message in the app. Students who turned on notifications also get it on their phone or PC.
          </p>
        </div>
      </div>

      {loadError && (
        <div className="auth-error" role="alert">
          <Icon name="warning" /> {loadError}. If this is the first time, run migration 0013_notifications.sql in the Supabase SQL Editor.
        </div>
      )}

      <div className="ledger-card card">
        <div className="card-header"><span aria-hidden><Icon name="announce" /></span> New message</div>
        <div className="card-body">
          <div className="auth-field">
            <span>Start from an idea</span>
            <div className="nt-ideas">
              {IDEAS.map((i) => (
                <button key={i.title} type="button" className="btn btn-ghost btn-sm" onClick={() => { setTitle(i.title); setBody(i.body); }}>{i.title}</button>
              ))}
            </div>
          </div>

          <label className="auth-field" style={{ marginTop: 12 }}>
            <span>Title <span className="nt-counter">{title.length}/{TITLE_MAX}</span></span>
            <input className="auth-input" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 🔥 Your streak is hungry" />
          </label>
          <label className="auth-field" style={{ marginTop: 12 }}>
            <span>Message <span className="nt-counter">{body.length}/{BODY_MAX}</span></span>
            <textarea className="auth-input" rows={2} value={body} maxLength={BODY_MAX} onChange={(e) => setBody(e.target.value)} placeholder="e.g. Feed it one query today." />
          </label>

          <div className="auth-field" style={{ marginTop: 12 }}>
            <span>Send to <span className="text-muted" style={{ fontWeight: 400, textTransform: 'none' }}>(none ticked = all sections)</span></span>
            <div className="lc-section-chips">
              {CLASS_SECTIONS.map((sec) => (
                <label key={sec} className={`lc-section-chip ${sections.includes(sec) ? 'on' : ''}`}>
                  <input type="checkbox" checked={sections.includes(sec)} onChange={() => toggle(sec)} />
                  {sec}
                </label>
              ))}
            </div>
          </div>

          <div className="nt-send">
            <button className="btn btn-gold" onClick={send} disabled={sending || !title.trim()}>{sending ? 'Sending…' : 'Send message'}</button>
            {reach && (
              <span className="text-sm text-muted">
                Reaches {reach.students} student{reach.students === 1 ? '' : 's'} in the app, {reach.push_students} of them on a phone or PC too.
              </span>
            )}
          </div>
          {message && <div className={`itest-msg itest-msg-${message.type === 'ok' ? 'success' : 'error'}`} role="status" style={{ marginTop: 12 }}>{message.text}</div>}
        </div>
      </div>

      <h3 style={{ margin: '20px 0 8px' }}>Sent messages</h3>
      {sent === null && <div className="loading-spinner" />}
      {sent?.length === 0 && !loadError && <p className="text-muted">Nothing sent yet.</p>}
      {sent && sent.length > 0 && (
        <div className="ledger-card card" style={{ overflowX: 'auto' }}>
          <table className="mam-table">
            <thead><tr><th>Message</th><th>Sent to</th><th>When</th><th>Phones</th><th>Actions</th></tr></thead>
            <tbody>
              {sent.map((n) => (
                <tr key={n.id}>
                  <td><strong>{n.title}</strong>{n.body && <div className="text-sm text-muted">{n.body}</div>}</td>
                  <td>{n.target_sections.length ? n.target_sections.join(', ') : 'All'}</td>
                  <td>{new Date(n.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td>
                  <td>{n.push_sent ?? '—'}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={async () => {
                    if (!confirm(`Delete “${n.title}”?\n\nIt disappears from students' bells. Phone notifications already delivered stay on their phones.`)) return;
                    const err = await deleteNotification(n.id);
                    if (err) setMessage({ type: 'error', text: err });
                    load();
                  }}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
