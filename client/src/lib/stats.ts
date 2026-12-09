import type { Doc, SessionData, SetEntry } from './db';
import { num } from './date';

export const filledSets = (a: SetEntry[] | undefined) => (a ?? []).filter((s) => num(s.r) !== null);

export const setsText = (a: SetEntry[]) =>
  a.map((s) => (num(s.w) !== null ? `${num(s.w)}×` : '') + num(s.r)).join(', ');

/** The most recent earlier session (not the current one) that logged this exercise. */
export function lastFor(sessions: Doc<SessionData>[], exercise: string, currentId: string, currentDate: string) {
  for (let i = sessions.length - 1; i >= 0; i--) {
    const s = sessions[i];
    if (s.id === currentId || s.data!.date > currentDate) continue;
    const f = filledSets(s.data!.sets[exercise]);
    if (f.length) return { date: s.data!.date, sets: f };
  }
  return null;
}

export interface Point {
  date: string;
  weight: number;
  reps: number;
  volume: number;
}

/** Best set (heaviest, then most reps) and total volume per session for one exercise. */
export function seriesFor(sessions: Doc<SessionData>[], exercise: string): Point[] {
  const out: Point[] = [];
  for (const s of sessions) {
    const f = filledSets(s.data!.sets[exercise]);
    if (!f.length) continue;
    let best = f[0];
    for (const z of f) {
      const w = num(z.w) ?? 0;
      const bw = num(best.w) ?? 0;
      if (w > bw || (w === bw && num(z.r)! > num(best.r)!)) best = z;
    }
    out.push({
      date: s.data!.date,
      weight: num(best.w) ?? 0,
      reps: num(best.r)!,
      volume: f.reduce((t, z) => t + (num(z.w) ?? 0) * num(z.r)!, 0),
    });
  }
  return out;
}

export function sessionTotals(s: SessionData) {
  let sets = 0;
  let volume = 0;
  for (const a of Object.values(s.sets)) {
    for (const z of filledSets(a)) {
      sets++;
      volume += (num(z.w) ?? 0) * num(z.r)!;
    }
  }
  return { sets, volume };
}
