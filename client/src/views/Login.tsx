import { useState } from 'react';
import { api } from '../lib/api';

export function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="card login"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
          await api.login(pw);
          onDone();
        } catch (x) {
          setErr((x as Error).message === 'Not logged in' ? 'Wrong password' : (x as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>Log in</h2>
      <label htmlFor="pw">Password</label>
      <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      {err && <p className="note">{err}</p>}
      <button className="btn pri" disabled={busy || !pw}>
        {busy ? 'Checking…' : 'Log in'}
      </button>
    </form>
  );
}
