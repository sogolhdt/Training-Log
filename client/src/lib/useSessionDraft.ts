import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type SessionData, type SetEntry } from './db';
import { emptySession, putDoc, sessionId } from './store';

type Slot = { id: string; sets: number };

const withRows = (s: SessionData, slots: Slot[]): SessionData => {
  const sets = { ...s.sets };
  for (const sl of slots) {
    const a = [...(sets[sl.id] ?? [])];
    while (a.length < sl.sets) a.push({ w: '', r: '', d: false });
    sets[sl.id] = a;
  }
  return { ...s, sets };
};

/**
 * Editable copy of one session. Edits update local state at once (so typing never lags)
 * and are written to IndexedDB in order. A newer copy arriving from another device replaces the draft.
 */
export function useSessionDraft(day: string, date: string, slots: Slot[]) {
  const id = sessionId(date, day);
  // Carries the id so a result left over from the previous session is ignored.
  const q = useLiveQuery(() => db.docs.get(id).then((doc) => ({ id, doc })), [id]);
  const current = q?.id === id ? q : undefined;
  const loaded = current !== undefined;
  const stored = current?.doc;

  const [draft, setDraft] = useState<SessionData>(() => emptySession(day, date));
  const draftRef = useRef(draft);
  const own = useRef(new Set<number>());
  const chain = useRef(Promise.resolve());
  const shownId = useRef<string | null>(null);

  useEffect(() => {
    if (!loaded) return;
    const switched = shownId.current !== id;
    let next: SessionData | null = null;
    if (stored && !stored.deleted && stored.data) {
      if (switched || !own.current.has(stored.updatedAt)) next = stored.data as SessionData;
    } else if (switched || stored?.deleted) {
      next = emptySession(day, date);
    }
    shownId.current = id;
    if (next) {
      draftRef.current = next;
      setDraft(next);
    }
  }, [id, loaded, stored, day, date]);

  const update = useCallback(
    (fn: (s: SessionData) => SessionData) => {
      if (shownId.current !== id) return; // not loaded yet: never overwrite what's stored
      const next = fn(withRows(draftRef.current, slots));
      draftRef.current = next;
      setDraft(next);
      chain.current = chain.current
        .then(async () => {
          own.current.add(await putDoc(id, 'session', next));
        })
        .catch(() => {});
    },
    [id, slots],
  );

  const setEntry = useCallback(
    (exercise: string, i: number, patch: Partial<SetEntry>) =>
      update((s) => ({ ...s, sets: { ...s.sets, [exercise]: s.sets[exercise].map((e, j) => (j === i ? { ...e, ...patch } : e)) } })),
    [update],
  );

  return {
    id,
    session: withRows(shownId.current === id ? draft : emptySession(day, date), slots),
    saved: !!stored && !stored.deleted,
    loaded: loaded && shownId.current === id,
    update,
    setEntry,
  };
}
