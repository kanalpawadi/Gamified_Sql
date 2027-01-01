import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { CLASS_SECTIONS } from '../data/sections';
import { supabase } from '../lib/supabaseClient';

/** Shown instead of labs until Mam approves: ask for access, or wait. */
export function LabAccess() {
  const { profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [prn, setPrn] = useState(profile?.prn ?? '');
  const [section, setSection] = useState(profile?.class_section ?? '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!profile) return null;

  const declined = Boolean(profile.lab_declined_at);
  const waiting = Boolean(profile.prn) && !declined;
  const prnAccount = Boolean(profile.prn) && profile.joined_with !== 'google'; // logs in with it, so it can't change

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: failed } = await supabase.rpc('request_lab_access', {
      p_class_section: section, p_full_name: name, p_prn: prn,
    });
    if (failed) setError(/schema cache|could not find/i.test(failed.message) ? 'Lab requests are not open yet. Please ask your teacher.' : failed.message);
    else await refreshProfile();
    setBusy(false);
  };

  const check = async () => {
    setBusy(true);
    setNote(null);
    await refreshProfile();
    setBusy(false);
    setNote('Not approved yet.'); // once approved, this card is replaced by the labs
  };

  return (
    <div className="labs-wrap">
      <div className="ledger-card card lab-access">
        {waiting ? (
          <>
            <h2>Waiting for your teacher</h2>
            <p>Labs and tests open here as soon as your teacher approves you. You can keep solving practice questions while you wait.</p>
            <dl>
              <div><dt>PRN</dt><dd>{profile.prn}</dd></div>
              <div><dt>Section</dt><dd>{profile.class_section ?? 'Not set'}</dd></div>
            </dl>
            <div className="flex gap-12 align-center">
              <button className="btn btn-primary" onClick={check} disabled={busy}>{busy ? 'Checking…' : 'Check again'}</button>
              <span role="status" className="text-muted">{note}</span>
            </div>
          </>
        ) : (
          <>
            <h2>Labs need your teacher’s permission</h2>
            <p>
              {declined
                ? 'Your teacher declined the last request. Check your details and ask again.'
                : 'Lab experiments and tests are only for college students. Send a request and your teacher will check it. Practice questions are open to everyone.'}
            </p>
            <form onSubmit={send}>
              <label className="auth-field"><span>Full name</span>
                <input className="auth-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} /></label>
              <label className="auth-field"><span>PRN</span>
                <input className="auth-input" value={prn} onChange={(e) => setPrn(e.target.value)} placeholder="e.g. 24uad025" autoCapitalize="none" required maxLength={40} disabled={prnAccount} /></label>
              <label className="auth-field"><span>Class section</span>
                <select className="auth-input" value={section} onChange={(e) => setSection(e.target.value)} required>
                  <option value="">Select your section…</option>
                  {CLASS_SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select></label>
              {error && <div className="auth-error" role="alert">{error}</div>}
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
