import { useState } from 'react';
import { api } from '../lib/api';
import { db } from '../lib/db';
import { today } from '../lib/date';
import { exportBackup, importBackup, putDoc, startDateOf, useProfile, useSessions } from '../lib/store';
import { markLoggedOut, syncNow, useSyncState } from '../lib/sync';

export function SettingsView() {
  const profile = useProfile();
  const sessions = useSessions() ?? [];
  const sync = useSyncState();
  const [msg, setMsg] = useState('');
  const start = startDateOf(profile, sessions[0]?.data!.date);

  const download = async () => {
    const data = await exportBackup();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `training-log-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const upload = async (f: File | undefined) => {
    if (!f) return;
    try {
      const n = await importBackup(JSON.parse(await f.text()));
      setMsg(`Imported ${n} item${n === 1 ? '' : 's'}.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const logout = async () => {
    await api.logout().catch(() => {});
    // Clear this device so the next person to log in here doesn't see your data.
    await db.delete();
    markLoggedOut();
    location.reload();
  };

  return (
    <>
      <div className="card">
        <h2>Program start</h2>
        <p className="mut">Sets the week number and which effort rule applies.</p>
        <input type="date" value={start} onChange={(e) => e.target.value && void putDoc('profile', 'profile', { start: e.target.value })} />
      </div>

      <div className="card">
        <h2>Sync</h2>
        <p>
          {sync.status === 'syncing' && 'Syncing…'}
          {sync.status === 'idle' && (sync.lastSync ? `Up to date · last synced ${new Date(sync.lastSync).toLocaleTimeString()}` : 'Up to date')}
          {sync.status === 'offline' && `Offline — ${sync.pending} change${sync.pending === 1 ? '' : 's'} waiting. They upload when you’re back online.`}
          {sync.status === 'error' && `Sync problem: ${sync.message}`}
        </p>
        <button className="btn" onClick={() => void syncNow()}>Sync now</button>
      </div>

      <div className="card">
        <h2>Backup</h2>
        <p className="mut">Your data lives on your server. A backup file of your logs (not photos and videos) is a good extra copy.</p>
        <div className="row">
          <button className="btn" onClick={() => void download()}>Download backup</button>
          <label className="btn file">
            Restore from file
            <input type="file" accept="application/json,.json" onChange={(e) => void upload(e.target.files?.[0])} />
          </label>
        </div>
        {msg && <p className="note">{msg}</p>}
      </div>

      <div className="card">
        <h2>Account</h2>
        <p className="mut">Logging out removes the data stored on this device. It stays on your server.</p>
        <button className="btn" onClick={() => void logout()} disabled={sync.pending > 0}>
          Log out
        </button>
        {sync.pending > 0 && <p className="mut small">Sync your pending changes first.</p>}
      </div>
    </>
  );
}
