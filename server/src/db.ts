import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export const DOC_TYPES = ['session', 'body', 'media', 'profile'] as const;
export type DocType = (typeof DOC_TYPES)[number];

export interface SyncDoc {
  id: string;
  type: DocType;
  data: unknown;
  updatedAt: number;
  deleted: boolean;
}

interface DocRow {
  id: string;
  type: DocType;
  data: string | null;
  updated_at: number;
  deleted: number;
  seq: number;
}

export interface MediaRow {
  id: string;
  mime: string;
  file: string;
  size: number;
  created_at: number;
}

export type Store = ReturnType<typeof openStore>;

export function openStore(dataDir: string) {
  fs.mkdirSync(path.join(dataDir, 'media'), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'app.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS docs (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      data TEXT,
      updated_at INTEGER NOT NULL,
      deleted INTEGER NOT NULL DEFAULT 0,
      seq INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS docs_seq ON docs(seq);
    CREATE TABLE IF NOT EXISTS media (
      id TEXT PRIMARY KEY,
      mime TEXT NOT NULL,
      file TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);

  const maxSeq = db.prepare('SELECT COALESCE(MAX(seq), 0) AS s FROM docs');
  const getDocStmt = db.prepare('SELECT * FROM docs WHERE id = ?');
  const getDoc = { get: (id: string) => getDocStmt.get(id) as DocRow | undefined };
  const upsertDoc = db.prepare(
    `INSERT INTO docs (id, type, data, updated_at, deleted, seq) VALUES (@id, @type, @data, @updated_at, @deleted, @seq)
     ON CONFLICT(id) DO UPDATE SET type=excluded.type, data=excluded.data, updated_at=excluded.updated_at, deleted=excluded.deleted, seq=excluded.seq`
  );
  const sinceStmt = db.prepare('SELECT * FROM docs WHERE seq > ? ORDER BY seq LIMIT 2000');
  const since = { all: (cursor: number) => sinceStmt.all(cursor) as unknown as DocRow[] };

  /** Run fn inside a transaction (node:sqlite has no transaction helper). */
  const transaction =
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const r = fn(...args);
        db.exec('COMMIT');
        return r;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    };

  const toDoc = (r: DocRow): SyncDoc => ({
    id: r.id,
    type: r.type,
    data: r.data == null ? null : JSON.parse(r.data),
    updatedAt: r.updated_at,
    deleted: !!r.deleted,
  });

  /** Apply client changes (last write wins on updatedAt) and return everything newer than `cursor`. */
  const sync = transaction((cursor: number, changes: SyncDoc[]) => {
    let seq = Number((maxSeq.get() as { s: number }).s);
    const rejected: DocRow[] = [];
    for (const c of changes) {
      const existing = getDoc.get(c.id);
      if (existing && existing.updated_at >= c.updatedAt) {
        // The server copy wins: send it back even if the client's cursor is past it.
        rejected.push(existing);
        continue;
      }
      upsertDoc.run({
        id: c.id,
        type: c.type,
        data: c.deleted ? null : JSON.stringify(c.data),
        updated_at: c.updatedAt,
        deleted: c.deleted ? 1 : 0,
        seq: ++seq,
      });
    }
    const rows = since.all(cursor);
    const next = rows.length ? rows[rows.length - 1].seq : Math.max(cursor, seq);
    const seen = new Set(rows.map((r) => r.id));
    const extra = rejected.filter((r) => !seen.has(r.id));
    return { changes: [...rows, ...extra].map(toDoc), cursor: next, more: rows.length === 2000 };
  });

  const mediaGet = db.prepare('SELECT * FROM media WHERE id = ?');
  const media = {
    get: { get: (id: string) => mediaGet.get(id) as MediaRow | undefined },
    insert: db.prepare('INSERT OR REPLACE INTO media (id, mime, file, size, created_at) VALUES (?, ?, ?, ?, ?)'),
    remove: db.prepare('DELETE FROM media WHERE id = ?'),
  };

  const sessions = {
    insert: db.prepare('INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)'),
    valid: db.prepare('SELECT token_hash FROM sessions WHERE token_hash = ? AND expires_at > ?'),
    remove: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
    purge: db.prepare('DELETE FROM sessions WHERE expires_at <= ?'),
  };

  return { db, sync, media, sessions, mediaDir: path.join(dataDir, 'media'), close: () => db.close() };
}
