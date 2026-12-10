import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

/** Email OTP sign-in for ops staff. UAE PASS is a labelled concept stub (no integration). */
export function Login({ notStaff, onSignedOut }: { notStaff: boolean; onSignedOut: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const send = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) setErr(error.message); else setStep('code');
  };
  const verify = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase!.auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setErr("That code didn't match. Check the email and try again.");
  };

  return (
    <div className="login">
      <div className="box">
        <div className="lockup" style={{ padding: 0 }}><img src="/logo.svg" alt="" /><span className="wordmark" style={{ color: 'var(--ink)' }}>broom<span style={{ color: 'var(--lagoon)' }}>up</span></span></div>
        <b>Ops dashboard sign in</b>
        {notStaff ? (
          <>
            <div className="review">This account is signed in but is not ops staff. An admin must set its role to crew, authority or admin (see README, "Make yourself admin").</div>
            <button className="btn" onClick={async () => { await supabase!.auth.signOut(); onSignedOut(); }}>Sign out</button>
          </>
        ) : step === 'email' ? (
          <>
            <label className="field">Work email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.ae" /></label>
            <button className="btn primary" disabled={!email.includes('@') || busy} onClick={send}>{busy ? 'Sending code' : 'Email me a code'}</button>
          </>
        ) : (
          <>
            <div className="small muted">We sent a 6-digit code to {email}.</div>
            <label className="field">Code<input inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} maxLength={10} /></label>
            <button className="btn primary" disabled={code.trim().length < 6 || busy} onClick={verify}>Sign in</button>
            <button className="btn" onClick={() => setStep('email')}>Use a different email</button>
          </>
        )}
        <button className="uaepass" onClick={() => setInfo('UAE PASS sign-in is planned once BroomUp is approved as a government partner.')}>
          <ShieldCheck size={16} /> Sign in with UAE PASS <span className="concept">Concept</span>
        </button>
        {info && <div className="small muted">{info}</div>}
        {err && <div className="err">{err}</div>}
      </div>
    </div>
  );
}
