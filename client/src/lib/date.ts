const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD (never toISOString, which is UTC). */
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());

/** Parse YYYY-MM-DD as a local date (new Date('2026-01-01') would be UTC). */
export const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const fmtLong = (s: string) => parseYmd(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtShort = (s: string) => parseYmd(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export const weekNumber = (start: string, now = new Date()) =>
  Math.max(1, Math.floor((now.getTime() - parseYmd(start).getTime()) / 864e5 / 7) + 1);

export const num = (v: unknown): number | null => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
