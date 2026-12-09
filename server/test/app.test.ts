import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';

let app: FastifyInstance;
let dir: string;
let cookie = '';

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tl-'));
  app = await buildApp({ password: 'correct horse battery', dataDir: dir, cookieSecure: false });
  const res = await app.inject({ method: 'POST', url: '/api/login', payload: { password: 'correct horse battery' } });
  cookie = String(res.headers['set-cookie']).split(';')[0];
});

afterEach(async () => {
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const sync = (since: number, changes: unknown[], c = cookie) =>
  app.inject({ method: 'POST', url: '/api/sync', headers: { cookie: c }, payload: { since, changes } });

describe('auth', () => {
  it('rejects API calls without a session', async () => {
    expect((await sync(0, [], '')).statusCode).toBe(401);
  });
  it('rejects a wrong password', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/login', payload: { password: 'nope' } });
    expect(res.statusCode).toBe(401);
  });
  it('logout ends the session', async () => {
    await app.inject({ method: 'POST', url: '/api/logout', headers: { cookie } });
    expect((await sync(0, [])).statusCode).toBe(401);
  });
});

describe('sync', () => {
  const doc = (updatedAt: number, w: string) => ({
    id: 's_2026-12-09_sun',
    type: 'session',
    updatedAt,
    data: { sets: { hipthrust: [{ w, r: '10', d: true }] } },
  });

  it('stores changes and returns them after the cursor', async () => {
    const a = (await sync(0, [doc(100, '60')])).json();
    expect(a.changes).toHaveLength(1);
    const b = (await sync(a.cursor, [])).json();
    expect(b.changes).toHaveLength(0);
  });

  it('keeps the newest write and sends the winner back to a stale client', async () => {
    const first = (await sync(0, [doc(200, '70')])).json();
    const stale = (await sync(first.cursor, [doc(100, '60')])).json();
    expect(stale.changes[0].data.sets.hipthrust[0].w).toBe('70');
  });

  it('records deletions as tombstones', async () => {
    await sync(0, [doc(100, '60')]);
    const res = (await sync(0, [{ ...doc(200, ''), deleted: true }])).json();
    expect(res.changes[0].deleted).toBe(true);
    expect(res.changes[0].data).toBeNull();
  });

  it('validates input', async () => {
    expect((await sync(0, [{ id: 'x', type: 'evil', updatedAt: 1 }])).statusCode).toBe(400);
  });
});

describe('media', () => {
  it('uploads, serves with range support and deletes', async () => {
    const boundary = 'XYZ';
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.mp4"\r\nContent-Type: video/mp4\r\n\r\n`),
      Buffer.alloc(1000, 7),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const up = await app.inject({
      method: 'PUT',
      url: '/api/media/abc-123',
      headers: { cookie, 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: body,
    });
    expect(up.statusCode).toBe(200);
    const part = await app.inject({ url: '/api/media/abc-123', headers: { cookie, range: 'bytes=0-99' } });
    expect(part.statusCode).toBe(206);
    expect(part.rawPayload.length).toBe(100);
    expect(part.headers['content-type']).toContain('video/mp4');
    await app.inject({ method: 'DELETE', url: '/api/media/abc-123', headers: { cookie } });
    expect((await app.inject({ url: '/api/media/abc-123', headers: { cookie } })).statusCode).toBe(404);
  });
});
