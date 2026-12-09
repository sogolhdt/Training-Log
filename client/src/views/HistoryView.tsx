import { useState } from 'react';
import { fmtLong } from '../lib/date';
import { dayByKey, ex } from '../lib/plan';
import { filledSets, sessionTotals, setsText } from '../lib/stats';
import { deleteDoc, useSessions } from '../lib/store';

export function HistoryView({ onOpen }: { onOpen: (day: string, date: string) => void }) {
  const sessions = useSessions();
  const [sure, setSure] = useState<string | null>(null);
  if (!sessions) return <p className="mut">Loading…</p>;
  const list = sessions.filter((s) => sessionTotals(s.data!).sets > 0 || s.data!.note || s.data!.pain !== null).reverse();
  if (!list.length)
    return (
      <div className="card">
        <h2>No sessions yet</h2>
        <p>Log your first workout and it shows up here.</p>
        <a className="btn pri" href="#log">Go to today’s session</a>
      </div>
    );

  return (
    <>
      <h2 className="page-h">
        {list.length} session{list.length > 1 ? 's' : ''}
      </h2>
      {list.map((doc) => {
        const s = doc.data!;
        const t = sessionTotals(s);
        return (
          <details className="hist" key={doc.id}>
            <summary>
              <span>
                <b>{fmtLong(s.date)}</b> · {dayByKey(s.day).name}
              </span>
              <span className="mut">
                {t.sets} sets · {Math.round(t.volume).toLocaleString()} kg{s.pain !== null ? ` · shoulder ${s.pain}` : ''}
              </span>
            </summary>
            <div className="bd">
              {Object.entries(s.sets).map(([id, a]) => {
                const f = filledSets(a);
                return f.length && ex(id) ? (
                  <p key={id}>
                    <b>{ex(id).name}</b> — {setsText(f)}
                  </p>
                ) : null;
              })}
              {s.note && <p className="mut">{s.note}</p>}
              <div className="row">
                <button className="btn sm" onClick={() => onOpen(s.day, s.date)}>
                  Open
                </button>
                <button
                  className="btn sm"
                  onBlur={() => setSure(null)}
                  onClick={() => (sure === doc.id ? void deleteDoc(doc.id) : setSure(doc.id))}
                >
                  {sure === doc.id ? 'Tap again to delete' : 'Delete'}
                </button>
              </div>
            </div>
          </details>
        );
      })}
    </>
  );
}
