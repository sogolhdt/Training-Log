import { useEffect, useRef, useState } from 'react';
import { fmtShort } from '../lib/date';

export function LineChart({ points, unit }: { points: { date: string; y: number }[]; unit: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w: W, h: H } = size;
  let body = null;
  if (W && points.length) {
    const l = 44, r = 14, t = 14, b = 26;
    let mn = Math.min(...points.map((p) => p.y));
    let mx = Math.max(...points.map((p) => p.y));
    if (mn === mx) { mn -= 5; mx += 5; }
    const pad = (mx - mn) * 0.12;
    mn -= pad; mx += pad;
    const x = (i: number) => (points.length === 1 ? (l + W - r) / 2 : l + (i * (W - l - r)) / (points.length - 1));
    const y = (v: number) => t + ((mx - v) / (mx - mn)) * (H - t - b);
    const ticks = [0, 1, 2].map((i) => mn + ((mx - mn) * (i + 0.5)) / 3);
    body = (
      <>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={l} x2={W - r} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={l - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--mut)">
              {Math.round(v)}
            </text>
          </g>
        ))}
        <path d={points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.y)}`).join('')} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.y)} r="4" fill="var(--card)" stroke="var(--acc)" strokeWidth="2">
            <title>{`${fmtShort(p.date)}: ${p.y} ${unit}`}</title>
          </circle>
        ))}
        <text x={l} y={H - 6} fontSize="12" fill="var(--mut)">{fmtShort(points[0].date)}</text>
        {points.length > 1 && (
          <text x={W - r} y={H - 6} textAnchor="end" fontSize="12" fill="var(--mut)">{fmtShort(points.at(-1)!.date)}</text>
        )}
      </>
    );
  }
  return (
    <div className="fig" ref={ref}>
      <svg width={W} height={H} role="img" aria-label={`Chart in ${unit}`}>{body}</svg>
    </div>
  );
}
