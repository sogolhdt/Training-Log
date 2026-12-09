import Dexie, { type EntityTable } from 'dexie';

export type DocType = 'session' | 'body' | 'media' | 'profile';

export interface SetEntry {
  w: string;
  r: string;
  d: boolean;
}
export interface SessionData {
  day: string;
  date: string;
  sets: Record<string, SetEntry[]>;
  pain: number | null;
  note: string;
}
export interface BodyData {
  date: string;
  weight: number | null;
  waist: number | null;
}
export interface MediaData {
  exercise: string;
  mediaId: string;
  kind: 'image' | 'video';
  createdAt: number;
}
export interface ProfileData {
  start: string;
}

export interface Doc<T = unknown> {
  id: string;
  type: DocType;
  data: T | null;
  updatedAt: number;
  deleted: boolean;
  /** 1 = changed locally and not yet accepted by the server */
  dirty: 0 | 1;
}

export interface LocalBlob {
  id: string;
  blob: Blob;
  mime: string;
  /** 0 = waiting to upload */
  uploaded: 0 | 1;
}

export interface Meta {
  key: string;
  value: unknown;
}

export const db = new Dexie('training-log') as Dexie & {
  docs: EntityTable<Doc, 'id'>;
  blobs: EntityTable<LocalBlob, 'id'>;
  meta: EntityTable<Meta, 'key'>;
};

db.version(1).stores({
  docs: 'id, type, dirty',
  blobs: 'id, uploaded',
  meta: 'key',
});

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const m = await db.meta.get(key);
  return (m?.value as T) ?? fallback;
}
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value });
