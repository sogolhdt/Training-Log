import type { Doc } from './db';

export class AuthError extends Error {}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: 'same-origin', ...init });
  if (res.status === 401) throw new AuthError('Not logged in');
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export type WireDoc = Omit<Doc, 'dirty'>;

export const api = {
  me: () => req<{ ok: true }>('/api/me'),
  login: (password: string) => req<{ ok: true }>('/api/login', json({ password })),
  logout: () => req<{ ok: true }>('/api/logout', { method: 'POST' }),
  sync: (since: number, changes: WireDoc[]) =>
    req<{ changes: WireDoc[]; cursor: number; more: boolean }>('/api/sync', json({ since, changes })),
  uploadMedia: (id: string, blob: Blob) => {
    const fd = new FormData();
    fd.append('file', blob, 'upload');
    return req<{ id: string }>(`/api/media/${encodeURIComponent(id)}`, { method: 'PUT', body: fd });
  },
  deleteMedia: (id: string) => req<{ ok: true }>(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

export const mediaUrl = (id: string) => `/api/media/${encodeURIComponent(id)}`;
