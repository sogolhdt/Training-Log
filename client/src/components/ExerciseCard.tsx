import { memo, useState } from 'react';
import type { SetEntry } from '../lib/db';
import { num } from '../lib/date';
import { fmtShort } from '../lib/date';
import { ex, repsLabel, restSeconds } from '../lib/plan';
import { setsText } from '../lib/stats';
import { addMedia, useMedia } from '../lib/store';
import { restTimer } from '../lib/timer';
import { MediaStrip } from './MediaStrip';

interface Props {
  id: string;
  sets: number;
  entries: SetEntry[];
  last: { date: string; sets: SetEntry[] } | null;
  disabled: boolean;
  onSet: (exercise: string, i: number, patch: Partial<SetEntry>) => void;
  onRows: (exercise: string, rows: SetEntry[]) => void;
}

export const ExerciseCard = memo(function ExerciseCard({ id, sets, entries, last, disabled, onSet, onRows }: Props) {
  const e = ex(id);
  const media = useMedia(id);
  const [uploading, setUploading] = useState(false);
  const top = e.reps === 'max' ? null : e.reps[1];
  const hitTop = !!last && top !== null && last.sets.length >= sets && last.sets.every((s) => (num(s.r) ?? 0) >= top);
  const demo = `https://www.youtube.com/results?search_query=${encodeURIComponent(e.name.replace(/ —.*/, '') + ' exercise form')}`;

  const toggleDone = (i: number) => {
    const s = entries[i];
    const patch: Partial<SetEntry> = { d: !s.d };
    if (!s.d && s.r === '') {
      // Ticking an empty row fills in the obvious rep count.
      const fixed = e.reps !== 'max' && e.reps[0] === e.reps[1] ? e.reps[0] : null;
      const prev = last?.sets[i] ? num(last.sets[i].r) : null;
      const r = fixed ?? (e.reps === 'max' ? prev : null);
      if (r !== null) patch.r = String(r);
    }
    onSet(id, i, patch);
    if (!s.d) restTimer.start(restSeconds(e));
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setUploading(true);
    try {
      await addMedia(id, f);
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="ex">
      <div className="ex-top">
        <h3>{e.name}</h3>
        <span className="rx">{repsLabel(e, sets)}</span>
      </div>
      {(e.cue || e.leftFirst) && (
        <p className="tip">
          {e.leftFirst && 'Left side first, match the right to it. '}
          {e.cue}
        </p>
      )}
      {last && (
        <p className="last">
          <b>Last · {fmtShort(last.date)}:</b> {setsText(last.sets)}
          {hitTop && <span className="up"> → you hit the top: add weight</span>}
        </p>
      )}
      {media && media.length > 0 && <MediaStrip items={media} label={e.name} />}
      <div className="sets">
        <span className="h">Set</span>
        <span className="h r">kg</span>
        <span className="h r">Reps</span>
        <span />
        {entries.map((s, i) => {
          const lw = last?.sets[i] ? num(last.sets[i].w) : null;
          return (
            <Row key={i}>
              <span className="n">{i + 1}</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label={`Set ${i + 1} kg`}
                value={s.w}
                placeholder={lw !== null ? String(lw) : 'kg'}
                disabled={disabled}
                onChange={(ev) => onSet(id, i, { w: ev.target.value.replace(/[^\d.,]/g, '') })}
              />
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Set ${i + 1} reps`}
                value={s.r}
                placeholder={e.reps === 'max' ? 'max' : String(e.reps[1])}
                disabled={disabled}
                onChange={(ev) => onSet(id, i, { r: ev.target.value.replace(/\D/g, '') })}
              />
              <button className="dn" aria-pressed={s.d} aria-label={`Set ${i + 1} done`} disabled={disabled} onClick={() => toggleDone(i)}>
                ✓
              </button>
            </Row>
          );
        })}
      </div>
      <div className="row">
        <button className="btn sm" disabled={disabled} onClick={() => onRows(id, [...entries, { w: entries.at(-1)?.w ?? '', r: '', d: false }])}>
          + Set
        </button>
        {entries.length > 1 && (
          <button className="btn sm" disabled={disabled} onClick={() => onRows(id, entries.slice(0, -1))}>
            − Set
          </button>
        )}
        <a className="btn sm" href={demo} target="_blank" rel="noopener noreferrer">
          Demo videos ↗
        </a>
        <label className={`btn sm file${uploading ? ' busy' : ''}`}>
          {uploading ? 'Adding…' : 'Add photo/video'}
          <input type="file" accept="image/*,video/*" onChange={(ev) => void onFile(ev.target.files?.[0]).then(() => (ev.target.value = ''))} />
        </label>
      </div>
    </section>
  );
});

const Row = ({ children }: { children: React.ReactNode }) => <>{children}</>;
