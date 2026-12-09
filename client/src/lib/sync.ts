import { useSyncExternalStore } from 'react';
import { api, AuthError } from './api';
import { db, getMeta, setMeta } from './db';

export type SyncState = {
  status: 'idle' | 'syncing' | 'offline' | 'error' | 'loggedOut';
  lastSync: number | null;
  pending: number;
  message?: string;
};

let state: SyncState = { status: 'idle', lastSync: null, pending: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<SyncState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
export const useSyncState = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  );
export const markLoggedOut = () => set({ status: 'loggedOut' });

async function uploadBlobs() {
  const waiting = await db.blobs.where('uploaded').equals(0).toArray();
  for (const b of waiting) {
    await api.uploadMedia(b.id, b.blob);
    // Videos are big: once they're on the server, stream them from there.
    if (b.mime.startsWith('video/')) await db.blobs.delete(b.id);
    else await db.blobs.update(b.id, { uploaded: 1 });
  }
}

async function deleteRemoteMedia() {
  const queue = await getMeta<string[]>('mediaDeletes', []);
  for (const id of queue) {
    await api.deleteMedia(id);
    await setMeta('mediaDeletes', (await getMeta<string[]>('mediaDeletes', [])).filter((x) => x !== id));
  }
}

let running = false;
let again = false;

export async function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return;
  }
  if (!navigator.onLine) {
    set({ status: 'offline', pending: await db.docs.where('dirty').equals(1).count() });
    return;
  }
  running = true;
  set({ status: 'syncing' });
  try {
    await uploadBlobs();
    await deleteRemoteMedia();
    let more = true;
    while (more) {
      const dirty = await db.docs.where('dirty').equals(1).limit(400).toArray();
      const since = await getMeta<number>('cursor', 0);
      const res = await api.sync(
        since,
        dirty.map(({ dirty: _d, ...rest }) => rest),
      );
      await db.transaction('rw', db.docs, db.meta, async () => {
        for (const c of res.changes) {
          const local = await db.docs.get(c.id);
          // A local edit made after the server's copy wins; it is pushed next round.
          if (local?.dirty && local.updatedAt > c.updatedAt) continue;
          await db.docs.put({ ...c, dirty: 0 });
        }
        for (const d of dirty) {
          const cur = await db.docs.get(d.id);
          if (cur && cur.dirty && cur.updatedAt === d.updatedAt) await db.docs.update(d.id, { dirty: 0 });
        }
        await db.meta.put({ key: 'cursor', value: res.cursor });
      });
      more = res.more || dirty.length === 400;
    }
    set({ status: 'idle', lastSync: Date.now(), pending: 0, message: undefined });
    await setMeta('lastSync', Date.now());
  } catch (e) {
    if (e instanceof AuthError) set({ status: 'loggedOut' });
    else if (e instanceof TypeError || !navigator.onLine) set({ status: 'offline' });
    else set({ status: 'error', message: (e as Error).message });
    set({ pending: await db.docs.where('dirty').equals(1).count() });
  } finally {
    running = false;
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Sync shortly after a local change, batching quick edits. */
export function scheduleSync(delay = 1500) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export function startSyncLoop() {
  void getMeta<number | null>('lastSync', null).then((t) => set({ lastSync: t }));
  void syncNow();
  const iv = setInterval(() => void syncNow(), 60_000);
  const onVis = () => document.visibilityState === 'visible' && void syncNow();
  const onOnline = () => void syncNow();
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('online', onOnline);
  return () => {
    clearInterval(iv);
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('online', onOnline);
  };
}
