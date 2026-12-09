import { useState } from 'react';
import { LineChart } from '../components/LineChart';
import type { BodyData } from '../lib/db';
import { fmtShort, num, today } from '../lib/date';
import { EXERCISES, ex } from '../lib/plan';
import { seriesFor } from '../lib/stats';
import { deleteDoc, putDoc, useBody, useSessions } from '../lib/store';

export function ProgressView() {
  const sessions = useSessions() ?? [];
  const body = useBody() ?? [];
  const ids = Object.keys(EXERCISES);
  const logged = ids.filter((i) => seriesFor(sessions, i).length);
  const [pick, setPick] = useState<string | null>(null);
  const cur = pick ?? logged[0] ?? 'hipthrust';
  const series = seriesFor(sessions, cur);
  const pain = sessions.filter((s) => s.data!.pain !== null).slice(-12);

  const [bd, setBd] = useState(today());
  const [bw, setBw] = useState('');
  const [wa, setWa] = useState('');
  const [sure, setSure] = useState<string | null>(null);
  const saveBody = async () => {
    const w = num(bw);
    const waist = num(wa);
    if (w === null && waist === null) return;
    const prev = body.find((b) => b.id === `b_${bd}`)?.data;
    await putDoc<BodyData>(`b_${bd}`, 'body', { date: bd, weight: w ?? prev?.weight ?? null, waist: waist ?? prev?.waist ?? null });
    setBw('');
    setWa('');
  };
  const weights = body.filter((b) => b.data!.weight !== null).map((b) => ({ date: b.data!.date, y: b.data!.weight! }));

  return (
    <>
      <div className="card">
        <h2>Lifts</h2>
        <select value={cur} onChange={(e) => setPick(e.target.value)} aria-label="Exercise" className="full">
          {logged.length > 0 && (
            <optgroup label="Logged">
              {logged.map((i) => (
                <option key={i} value={i}>{ex(i).name}</option>
              ))}
            </optgroup>
          )}
          <optgroup label="All">
            {ids.filter((i) => !logged.includes(i)).map((i) => (
              <option key={i} value={i}>{ex(i).name}</option>
            ))}
          </optgroup>
        </select>
        {series.length ? (
          <>
            <LineChart points={series.map((p) => ({ date: p.date, y: p.weight }))} unit="kg" />
            <table>
              <thead>
                <tr><th>Date</th><th className="r">Best set</th><th className="r">Volume</th></tr>
              </thead>
              <tbody>
                {series.slice().reverse().slice(0, 10).map((p, i) => (
                  <tr key={i}>
                    <td>{fmtShort(p.date)}</td>
                    <td className="r">{p.weight} kg × {p.reps}</td>
                    <td className="r">{Math.round(p.volume)} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="mut">No sets logged for this one yet.</p>
        )}
      </div>

      <div className="card">
        <h2>Body</h2>
        <form className="row" onSubmit={(e) => { e.preventDefault(); void saveBody(); }}>
          <input type="date" value={bd} max={today()} onChange={(e) => setBd(e.target.value || today())} aria-label="Date" />
          <input type="text" inputMode="decimal" placeholder="Weight kg" value={bw} onChange={(e) => setBw(e.target.value)} aria-label="Bodyweight kg" className="w8" />
          <input type="text" inputMode="decimal" placeholder="Waist cm" value={wa} onChange={(e) => setWa(e.target.value)} aria-label="Waist cm" className="w8" />
          <button className="btn pri" type="submit">Save</button>
        </form>
        {weights.length > 1 && <LineChart points={weights} unit="kg" />}
        {body.length ? (
          <table>
            <thead>
              <tr><th>Date</th><th className="r">Weight</th><th className="r">Waist</th><th /></tr>
            </thead>
            <tbody>
              {body.slice().reverse().slice(0, 10).map((b) => (
                <tr key={b.id}>
                  <td>{fmtShort(b.data!.date)}</td>
                  <td className="r">{b.data!.weight !== null ? `${b.data!.weight} kg` : '–'}</td>
                  <td className="r">{b.data!.waist !== null ? `${b.data!.waist} cm` : '–'}</td>
                  <td className="r">
                    <button className="btn sm" onBlur={() => setSure(null)} onClick={() => (sure === b.id ? void deleteDoc(b.id) : setSure(b.id))} aria-label="Delete entry">
                      {sure === b.id ? 'Sure?' : '✕'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mut">Weigh in once a week, same time of day. During a recomp the scale moves slowly; waist and lifts tell you more.</p>
        )}
      </div>

      <div className="card">
        <h2>Left shoulder</h2>
        {pain.length ? (
          pain.map((s) => (
            <div className="bar" key={s.id}>
              <span>{fmtShort(s.data!.date)}</span>
              <span><i style={{ width: `${Math.max(2, s.data!.pain! * 10)}%`, background: s.data!.pain! > 3 ? 'var(--acc)' : 'var(--ok)' }} /></span>
              <b>{s.data!.pain}</b>
            </div>
          ))
        ) : (
          <p className="mut">Rate the burn on upper days and the trend shows here. It should drift down over 4–6 weeks.</p>
        )}
      </div>
    </>
  );
}
