import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { DOC_TYPES, openStore, type SyncDoc } from './db.js';

export interface AppConfig {
  password: string;
  dataDir: string;
  clientDir?: string;
  cookieSecure: boolean;
  logger?: boolean;
}

const COOKIE = 'tl_session';
const SESSION_DAYS = 180;
const MAX_UPLOAD = 300 * 1024 * 1024;
const ID_RE = /^[A-Za-z0-9_-]{1,100}$/;
const DOC_ID_RE = /^[A-Za-z0-9_:.-]{1,200}$/;
const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest();
const hashToken = (t: string) => sha256(t).toString('hex');

export async function buildApp(cfg: AppConfig): Promise<FastifyInstance> {
  if (!cfg.password || cfg.password.length < 8) throw new Error('APP_PASSWORD must be set (8+ characters)');
  const store = openStore(cfg.dataDir);
  const app = Fastify({ logger: cfg.logger ?? false, bodyLimit: 5 * 1024 * 1024, trustProxy: true });
  app.addHook('onClose', async () => store.close());

  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD, files: 1 } });
  const hasClient = !!cfg.clientDir && fs.existsSync(path.join(cfg.clientDir, 'index.html'));
  await app.register(fastifyStatic, {
    root: hasClient ? cfg.clientDir! : store.mediaDir,
    serve: hasClient,
    wildcard: false,
    index: ['index.html'],
    setHeaders(res, file) {
      // The service worker and HTML must never be cached, so new versions arrive.
      if (file.endsWith('.html') || file.endsWith('sw.js') || file.endsWith('.webmanifest')) {
        res.header('Cache-Control', 'no-cache');
      } else if (file.includes(`${path.sep}assets${path.sep}`)) {
        res.header('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  });

  app.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'same-origin');
    reply.header('X-Frame-Options', 'DENY');
  });

  // ---- auth ----
  const expected = sha256(cfg.password);
  const attempts = new Map<string, { n: number; until: number }>();
  const authed = (req: FastifyRequest) => {
    const t = req.cookies[COOKIE];
    return !!t && !!store.sessions.valid.get(hashToken(t), Date.now());
  };

  app.addHook('onRequest', async (req, reply) => {
    const url = req.url.split('?')[0];
    if (!url.startsWith('/api/') || url === '/api/login' || url === '/api/health') return;
    if (!authed(req)) return reply.code(401).send({ error: 'unauthorized' });
  });

  app.get('/api/health', async () => ({ ok: true }));

  app.post<{ Body: { password?: unknown } }>('/api/login', async (req, reply) => {
    const ip = req.ip;
    const a = attempts.get(ip);
    if (a && a.n >= 10 && a.until > Date.now()) return reply.code(429).send({ error: 'Too many attempts. Try again later.' });
    const pw = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!crypto.timingSafeEqual(sha256(pw), expected)) {
      const cur = a && a.until > Date.now() ? a : { n: 0, until: Date.now() + 15 * 60_000 };
      cur.n++;
      attempts.set(ip, cur);
      return reply.code(401).send({ error: 'Wrong password' });
    }
    attempts.delete(ip);
    store.sessions.purge.run(Date.now());
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    store.sessions.insert.run(hashToken(token), now, now + SESSION_DAYS * 864e5);
    reply.setCookie(COOKIE, token, {
      httpOnly: true,
      secure: cfg.cookieSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_DAYS * 86400,
    });
    return { ok: true };
  });

  app.post('/api/logout', async (req, reply) => {
    const t = req.cookies[COOKIE];
    if (t) store.sessions.remove.run(hashToken(t));
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/me', async () => ({ ok: true }));

  // ---- sync ----
  app.post<{ Body: { since?: unknown; changes?: unknown } }>('/api/sync', async (req, reply) => {
    const since = Number(req.body?.since ?? 0);
    const raw = Array.isArray(req.body?.changes) ? req.body.changes : [];
    if (!Number.isFinite(since) || since < 0 || raw.length > 500) return reply.code(400).send({ error: 'bad request' });
    const changes: SyncDoc[] = [];
    for (const c of raw as Record<string, unknown>[]) {
      if (
        !c ||
        typeof c.id !== 'string' ||
        !DOC_ID_RE.test(c.id) ||
        !DOC_TYPES.includes(c.type as never) ||
        typeof c.updatedAt !== 'number' ||
        !Number.isFinite(c.updatedAt)
      ) {
        return reply.code(400).send({ error: 'bad change' });
      }
      if (JSON.stringify(c.data ?? null).length > 256 * 1024) return reply.code(413).send({ error: 'doc too large' });
      changes.push({ id: c.id, type: c.type as SyncDoc['type'], data: c.data ?? null, updatedAt: c.updatedAt, deleted: !!c.deleted });
    }
    return store.sync(since, changes);
  });

  // ---- media ----
  app.put<{ Params: { id: string } }>('/api/media/:id', async (req, reply) => {
    const { id } = req.params;
    if (!ID_RE.test(id)) return reply.code(400).send({ error: 'bad id' });
    if (store.media.get.get(id)) return { id };
    const part = await req.file();
    if (!part) return reply.code(400).send({ error: 'no file' });
    const ext = MIME_EXT[part.mimetype];
    if (!ext) {
      part.file.resume();
      return reply.code(415).send({ error: 'Only photos and videos are supported' });
    }
    const file = `${id}.${ext}`;
    const dest = path.join(store.mediaDir, file);
    const tmp = dest + '.part';
    try {
      await pipeline(part.file, fs.createWriteStream(tmp));
      if (part.file.truncated) throw new Error('too large');
      fs.renameSync(tmp, dest);
    } catch {
      fs.rmSync(tmp, { force: true });
      return reply.code(413).send({ error: 'Upload failed or file too large (max 300 MB)' });
    }
    store.media.insert.run(id, part.mimetype, file, fs.statSync(dest).size, Date.now());
    return { id };
  });

  app.get<{ Params: { id: string } }>('/api/media/:id', async (req, reply) => {
    const row = ID_RE.test(req.params.id) ? store.media.get.get(req.params.id) : undefined;
    if (!row) return reply.code(404).send({ error: 'not found' });
    reply.header('Cache-Control', 'private, max-age=31536000, immutable');
    reply.type(row.mime);
    // sendFile handles Range requests, which iOS Safari needs to play video.
    return reply.sendFile(row.file, store.mediaDir, { cacheControl: false });
  });

  app.delete<{ Params: { id: string } }>('/api/media/:id', async (req) => {
    const row = ID_RE.test(req.params.id) ? store.media.get.get(req.params.id) : undefined;
    if (row) {
      fs.rmSync(path.join(store.mediaDir, row.file), { force: true });
      store.media.remove.run(row.id);
    }
    return { ok: true };
  });

  // ---- SPA fallback ----
  app.setNotFoundHandler((req, reply) => {
    if (hasClient && req.method === 'GET' && !req.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-cache');
      return reply.sendFile('index.html');
    }
    return reply.code(404).send({ error: 'not found' });
  });

  return app;
}
