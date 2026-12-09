import { useEffect, useState } from 'react';
import { api, AuthError } from './lib/api';
import { getMeta, setMeta } from './lib/db';
import { today, weekNumber } from './lib/date';
import { defaultDayKey, phaseFor } from './lib/plan';
import { startDateOf, useProfile, useSessions } from './lib/store';
import { startSyncLoop, syncNow, useSyncState } from './lib/sync';
import { useRestTimer, restTimer } from './lib/timer';
import { HistoryView } from './views/HistoryView';
import { LogView } from './views/LogView';
import { Login } from './views/Login';
import { ProgressView } from './views/ProgressView';
import { SettingsView } from './views/SettingsView';

const VIEWS = [
  ['log', 'Log'],
  ['history', 'History'],
  ['progress', 'Progress'],
  ['settings', 'Settings'],
] as const;
type View = (typeof VIEWS)[number][0];
const viewFromHash = (): View => (VIEWS.find(([k]) => k === location.hash.slice(1))?.[0] ?? 'log');

type Auth = 'checking' | 'in' | 'out';

export function App() {
  const [auth, setAuth] = useState<Auth>('checking');
  const sync = useSyncState();

  useEffect(() => {
    (async () => {
      // Offline-first: if this device has logged in before, open straight away and check in the background.
      const known = await getMeta('authed', false);
      if (known) setAuth('in');
      try {
        await api.me();
        await setMeta('authed', true);
        setAuth('in');
      } catch (e) {
        if (e instanceof AuthError) {
          await setMeta('authed', false);
          setAuth('out');
        } else if (!known) setAuth('out');
      }
    })();
  }, []);

  useEffect(() => {
    if (sync.status === 'loggedOut') {
      void setMeta('authed', false);
      setAuth('out');
    }
  }, [sync.status]);

  useEffect(() => (auth === 'in' ? startSyncLoop() : undefined), [auth]);

  if (auth === 'checking') return <Shell><p className="mut">Loading…</p></Shell>;
  if (auth === 'out')
    return (
      <Shell>
        <Login
          onDone={async () => {
            await setMeta('authed', true);
            setAuth('in');
            void syncNow();
          }}
        />
      </Shell>
    );
  return <Main />;
}

function Main() {
  const [view, setView] = useState<View>(viewFromHash);
  const [cur, setCur] = useState(() => ({ day: defaultDayKey(), date: today() }));
  const sessions = useSessions();
  const profile = useProfile();
  const sync = useSyncState();

  useEffect(() => {
    const on = () => {
      setView(viewFromHash());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  const week = weekNumber(startDateOf(profile, sessions?.[0]?.data!.date));
  const open = (day: string, date: string) => {
    setCur({ day, date });
    if (view !== 'log') location.hash = 'log';
  };

  return (
    <Shell
      phase={`Week ${week} · ${phaseFor(week)}`}
      sync={sync.status === 'offline' ? 'Offline' : sync.status === 'error' ? 'Sync problem' : sync.status === 'syncing' ? 'Syncing' : 'Synced'}
      syncState={sync.status}
    >
      <nav className="tabs">
        {VIEWS.map(([k, label]) => (
          <a key={k} href={`#${k}`} aria-current={view === k ? 'page' : undefined}>
            {label}
          </a>
        ))}
      </nav>
      <main>
        {view === 'log' && <LogView day={cur.day} date={cur.date} onPick={(day, date) => setCur({ day, date })} />}
        {view === 'history' && <HistoryView onOpen={open} />}
        {view === 'progress' && <ProgressView />}
        {view === 'settings' && <SettingsView />}
      </main>
      <RestBar />
    </Shell>
  );
}

function Shell({ children, phase, sync, syncState }: { children: React.ReactNode; phase?: string; sync?: string; syncState?: string }) {
  return (
    <>
      <header className="hd">
        <div className="in">
          <div className="hd-row">
            <h1>Training Log</h1>
            {sync && <span className={`sync s-${syncState}`}>{sync}</span>}
          </div>
          <p>{phase ?? 'Glutes first, shoulder rebuilt, every lift written down.'}</p>
        </div>
      </header>
      <div className="wrap">{children}</div>
    </>
  );
}

function RestBar() {
  const left = useRestTimer();
  if (left === null) return null;
  const go = left <= 0;
  return (
    <div className={`timer${go ? ' go' : ''}`} role="timer" aria-live={go ? 'assertive' : 'off'}>
      <div className="timer-in">
        <span>Rest</span>
        <b>{go ? 'Go — next set' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</b>
        <button className="btn sm" onClick={() => restTimer.add(30)}>+30 s</button>
        <button className="btn sm" onClick={() => restTimer.stop()}>Done</button>
      </div>
    </div>
  );
}
