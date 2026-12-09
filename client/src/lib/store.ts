import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta, setMeta, type BodyData, type Doc, type DocType, type MediaData, type ProfileData, type SessionData } from './db';
import { scheduleSync } from './sync';
import { today } from './date';

export async function putDoc<T>(id: string, type: DocType, data: T) {
  // updatedAt must always move forward, even if the clock jumps back.
  const prev = await db.docs.get(id);
  const updatedAt = Math.max(Date.now(), (prev?.updatedAt ?? 0) + 1);
  await db.docs.put({ id, type, data, updatedAt, deleted: false, dirty: 1 });
  scheduleSync();
  return updatedAt;
}

export async function deleteDoc(id: string) {
  const prev = await db.docs.get(id);
  if (!prev) return;
  await db.docs.put({ ...prev, data: null, deleted: true, updatedAt: Math.max(Date.now(), prev.updatedAt + 1), dirty: 1 });
  scheduleSync();
}

const live = <T>(type: DocType) =>
  db.docs
    .where('type')
    .equals(type)
    .filter((d) => !d.deleted && d.data != null)
    .toArray() as Promise<Doc<T>[]>;

export const sessionId = (date: string, day: string) => `s_${date}_${day}`;

export function useSessions() {
  return useLiveQuery(async () => {
    const all = await live<SessionData>('session');
    return all.sort((a, b) => (a.data!.date < b.data!.date ? -1 : a.data!.date > b.data!.date ? 1 : a.updatedAt - b.updatedAt));
  }, []);
}

export function useBody() {
  return useLiveQuery(async () => (await live<BodyData>('body')).sort((a, b) => (a.data!.date < b.data!.date ? -1 : 1)), []);
}

export function useMedia(exercise: string) {
  return useLiveQuery(
    async () => (await live<MediaData>('media')).filter((m) => m.data!.exercise === exercise).sort((a, b) => a.data!.createdAt - b.data!.createdAt),
    [exercise],
  );
}

export function useProfile() {
  return useLiveQuery(async () => {
    const p = await db.docs.get('profile');
    return p && !p.deleted ? (p.data as ProfileData) : null;
  }, []);
}

export async function addMedia(exercise: string, file: File) {
  const mediaId = crypto.randomUUID();
  const kind = file.type.startsWith('video/') ? 'video' : 'image';
  await db.blobs.put({ id: mediaId, blob: file, mime: file.type, uploaded: 0 });
  await putDoc<MediaData>(`m_${mediaId}`, 'media', { exercise, mediaId, kind, createdAt: Date.now() });
}

export async function removeMedia(docId: string, mediaId: string) {
  await deleteDoc(docId);
  const local = await db.blobs.get(mediaId);
  await db.blobs.delete(mediaId);
  // Only ask the server to delete what it has (or will have) received.
  if (!local || local.uploaded) {
    await setMeta('mediaDeletes', [...(await getMeta<string[]>('mediaDeletes', [])), mediaId]);
  }
  scheduleSync();
}

export interface Backup {
  app: 'training-log';
  version: 1;
  exportedAt: string;
  docs: { id: string; type: DocType; data: unknown; updatedAt: number }[];
}

export async function exportBackup(): Promise<Backup> {
  const docs = (await db.docs.toArray()).filter((d) => !d.deleted).map(({ id, type, data, updatedAt }) => ({ id, type, data, updatedAt }));
  return { app: 'training-log', version: 1, exportedAt: new Date().toISOString(), docs };
}

/** Merge a backup: anything newer in the file replaces what's here. */
export async function importBackup(b: Backup): Promise<number> {
  if (b?.app !== 'training-log' || !Array.isArray(b.docs)) throw new Error('That file is not a Training Log backup');
  let n = 0;
  await db.transaction('rw', db.docs, async () => {
    for (const d of b.docs) {
      if (typeof d.id !== 'string' || !['session', 'body', 'media', 'profile'].includes(d.type)) continue;
      const cur = await db.docs.get(d.id);
      if (cur && cur.updatedAt >= d.updatedAt) continue;
      await db.docs.put({ id: d.id, type: d.type, data: d.data, updatedAt: Math.max(Date.now(), d.updatedAt), deleted: false, dirty: 1 });
      n++;
    }
  });
  scheduleSync(200);
  return n;
}

export const emptySession = (day: string, date: string): SessionData => ({ day, date, sets: {}, pain: null, note: '' });
export const startDateOf = (profile: ProfileData | null | undefined, firstSession?: string) => profile?.start ?? firstSession ?? today();
