import { useCallback, useMemo } from 'react';
import { ExerciseCard } from '../components/ExerciseCard';
import type { SetEntry } from '../lib/db';
import { today } from '../lib/date';
import { DAYS, dayByKey, dayLabel, slotsOf } from '../lib/plan';
import { lastFor } from '../lib/stats';
import { useSessions } from '../lib/store';
import { useSessionDraft } from '../lib/useSessionDraft';

export function LogView({ day, date, onPick }: { day: string; date: string; onPick: (day: string, date: string) => void }) {
  const d = dayByKey(day);
  const slots = useMemo(() => slotsOf(d), [d]);
  const { id, session, saved, loaded, update, setEntry } = useSessionDraft(day, date, slots);
  const sessions = useSessions() ?? [];

  const onRows = useCallback(
    (exercise: string, rows: SetEntry[]) => update((s) => ({ ...s, sets: { ...s.sets, [exercise]: rows } })),
    [update],
  );

  let total = 0;
  let done = 0;
  for (const s of slots) {
    total += session.sets[s.id].length;
    done += session.sets[s.id].filter((x) => x.d).length;
  }
  const pain = session.pain;

  return (
    <>
      <div className="chips" role="group" aria-label="Session">
        {DAYS.map((x) => (
          <button key={x.key} className="chip" aria-pressed={x.key === day} onClick={() => onPick(x.key, date)}>
            <b>{dayLabel(x)}</b>
            <span>{x.name}</span>
          </button>
        ))}
      </div>

      <div className="dayhd">
        <div>
          <h2>{d.name}</h2>
          <p>{d.sub}</p>
        </div>
        <label className="date-l">
          Date
          <input type="date" value={date} max={today()} onChange={(e) => e.target.value && onPick(day, e.target.value)} />
        </label>
      </div>
      <div className="prog" aria-hidden="true">
        <i style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <p className="mut small">
        {done} of {total} sets done{saved ? ' · saved' : ''}
      </p>

      {d.blocks.map((b) => (
        <div key={b.title}>
          <h3 className="blk">{b.title}</h3>
          {b.slots.map((sl) => (
            <ExerciseCard
              key={sl.id}
              id={sl.id}
              sets={sl.sets ?? slots.find((x) => x.id === sl.id)!.sets}
              entries={session.sets[sl.id]}
              last={lastFor(sessions, sl.id, id, date)}
              disabled={!loaded}
              onSet={setEntry}
              onRows={onRows}
            />
          ))}
        </div>
      ))}

      {d.shoulderCheck && (
        <div className="card">
          <h2>Left shoulder</h2>
          <p className="mut">Burning during the rehab work, 0–10. Up to 3 that’s gone by tomorrow is fine. Sharp or lingering pain: go lighter.</p>
          <div className="pain">
            {Array.from({ length: 11 }, (_, i) => (
              <button key={i} aria-pressed={pain === i} disabled={!loaded} onClick={() => update((s) => ({ ...s, pain: s.pain === i ? null : i }))}>
                {i}
              </button>
            ))}
          </div>
          {pain !== null && pain > 3 && (
            <p className="note">
              Above 3: drop the load next session. If it stays high, or you get tingling, night pain or pain at rest, see a physio.
            </p>
          )}
        </div>
      )}

      <div className="card">
        <h2>Notes</h2>
        <textarea
          value={session.note}
          disabled={!loaded}
          placeholder="Energy, sleep, anything that felt off…"
          onChange={(e) => update((s) => ({ ...s, note: e.target.value }))}
        />
      </div>
    </>
  );
}
