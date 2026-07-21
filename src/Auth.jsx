import { useState } from 'react';
import { supabase } from './data';
import { C, SANS } from './lib';
import { Card, Eyebrow, Btn, Field } from './ui';

export default function Auth() {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [mode, setMode] = useState('in');   // 'in' | 'up'
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (!email.trim() || !pw) { setMsg('Enter an email and a password.'); return; }
    setBusy(true); setMsg(null);
    const fn = mode === 'in' ? 'signInWithPassword' : 'signUp';
    const { error } = await supabase.auth[fn]({ email: email.trim(), password: pw });
    setBusy(false);
    if (error) setMsg(error.message);
    else if (mode === 'up') setMsg('Account created. If your project has email confirmation on, check your inbox, then sign in.');
  };

  return (
    <div style={{ maxWidth: 380, margin: '0 auto', paddingTop: 60 }}>
      <Card>
        <Eyebrow>{mode === 'in' ? 'Sign in' : 'Create your account'}</Eyebrow>
        <div style={{ display: 'grid', gap: 16, marginBottom: 20 }}>
          <Field label="Email" type="email" value={email} onChange={setEmail} placeholder="you@example.com" />
          <Field label="Password" type="password" value={pw} onChange={setPw} placeholder="••••••••" />
        </div>
        <Btn variant="solid" onClick={go} disabled={busy} style={{ width: '100%', padding: 12 }}>
          {busy ? 'Working…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </Btn>
        {msg && (
          <div style={{ font: `400 11px/1.5 ${SANS}`, color: C.alert, marginTop: 14 }}>{msg}</div>
        )}
        <div style={{ font: `400 11px/1.5 ${SANS}`, color: C.mute, marginTop: 18 }}>
          {mode === 'in' ? 'First time on this device? ' : 'Already have an account? '}
          <button type="button" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null); }}
            style={{ font: `500 11px ${SANS}`, color: C.proj, background: 'none',
                     border: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline' }}>
            {mode === 'in' ? 'Create an account' : 'Sign in'}
          </button>
        </div>
      </Card>
      <div style={{ font: `400 10px/1.6 ${SANS}`, color: C.faint, textAlign: 'center', padding: '0 20px' }}>
        Signing in stays put for months, so you should only do this once per device.
      </div>
    </div>
  );
}
