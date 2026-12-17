import { useMemo, useRef, useState, type ReactNode } from 'react';
import { parseISODate, formatDate } from '../domain/dates';

/**
 * Graphiques SVG légers, sans dépendance. Ils n'affichent que les points fournis :
 * aucune donnée n'est interpolée ni inventée.
 * Couleurs : bleu électrique (série principale), bleu clair pointillé (moyenne / estimation).
 */
export const SERIES_COLORS = ['#2f7cf6', '#6cbcff'];

export interface LineSeries {
  name: string;
  points: { date: string; value: number }[];
  dashed?: boolean;
  dots?: boolean;
  color?: string;
}

const W = 340;
const H = 190;
const PAD = { l: 40, r: 12, t: 12, b: 26 };

function niceTicks(min: number, max: number, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) ?? step0;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

const t = (d: string) => parseISODate(d).getTime();

export function LineChart({ series, format, height = H, empty, target }: {
  series: LineSeries[]; format: (v: number) => string; height?: number; empty?: ReactNode;
  target?: { value: number; label: string };
}) {
  const [hover, setHover] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const all = series.flatMap((s) => s.points);
  const dates = useMemo(() => [...new Set(all.map((p) => p.date))].sort(), [all]);

  if (!all.length) return <>{empty}</>;

  const values = all.map((p) => p.value).concat(target ? [target.value] : []);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const yMin = ticks[0]; const yMax = ticks[ticks.length - 1];
  const x0 = t(dates[0]); const x1 = t(dates[dates.length - 1]);
  const ih = height - PAD.t - PAD.b; const iw = W - PAD.l - PAD.r;
  const X = (d: string) => (x1 === x0 ? PAD.l + iw / 2 : PAD.l + ((t(d) - x0) / (x1 - x0)) * iw);
  const Y = (v: number) => PAD.t + (1 - (v - yMin) / (yMax - yMin || 1)) * ih;

  const xLabels = dates.length <= 1 ? dates : [dates[0], dates[Math.floor((dates.length - 1) / 2)], dates[dates.length - 1]].filter((d, i, a) => a.indexOf(d) === i);

  const pick = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((clientX - r.left) / r.width) * W;
    let best = dates[0]; let bd = Infinity;
    for (const d of dates) { const dd = Math.abs(X(d) - x); if (dd < bd) { bd = dd; best = d; } }
    setHover(best);
  };

  return (
    <div className="relative select-none">
      {series.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
          {series.map((s, i) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <svg width="18" height="6" aria-hidden><line x1="0" y1="3" x2="18" y2="3" stroke={s.color ?? SERIES_COLORS[i]} strokeWidth="2" strokeDasharray={s.dashed ? '4 3' : undefined} /></svg>
              {s.name}
            </span>
          ))}
        </div>
      )}
      <svg ref={svgRef} viewBox={`0 0 ${W} ${height}`} className="w-full touch-pan-y"
        onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && pick(e.clientX)}
        onPointerLeave={() => setHover(null)} role="img" aria-label={series.map((s) => s.name).join(', ')}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={Y(v)} y2={Y(v)} stroke="#232a37" strokeWidth="1" />
            <text x={PAD.l - 6} y={Y(v) + 3.5} textAnchor="end" fontSize="10" fill="#8b95a7">{format(v)}</text>
          </g>
        ))}
        {xLabels.map((d, i) => (
          <text key={d} x={X(d)} y={height - 8} fontSize="10" fill="#8b95a7"
            textAnchor={xLabels.length === 1 ? 'middle' : i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}>{formatDate(d)}</text>
        ))}
        {target && (
          <g>
            <line x1={PAD.l} x2={W - PAD.r} y1={Y(target.value)} y2={Y(target.value)} stroke="#8b95a7" strokeWidth="1" strokeDasharray="2 4" />
            <text x={W - PAD.r} y={Y(target.value) - 4} textAnchor="end" fontSize="10" fill="#8b95a7">{target.label}</text>
          </g>
        )}
        {series.map((s, i) => {
          const c = s.color ?? SERIES_COLORS[i];
          const pts = [...s.points].sort((a, b) => a.date.localeCompare(b.date));
          const d = pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.date).toFixed(1)},${Y(p.value).toFixed(1)}`).join(' ');
          return (
            <g key={s.name}>
              {pts.length > 1 && <path d={d} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 4' : undefined} />}
              {(s.dots ?? !s.dashed) && pts.map((p) => (
                <circle key={p.date} cx={X(p.date)} cy={Y(p.value)} r={pts.length > 40 ? 2.5 : 4} fill={c} stroke="#11151d" strokeWidth="2" />
              ))}
            </g>
          );
        })}
        {hover && (
          <line x1={X(hover)} x2={X(hover)} y1={PAD.t} y2={height - PAD.b} stroke="#6cbcff" strokeOpacity=".5" strokeWidth="1" />
        )}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute top-6 rounded-lg border border-line bg-raised/95 px-2.5 py-1.5 text-xs shadow-card"
          style={{ left: `${Math.min(70, Math.max(2, (X(hover) / W) * 100 - 15))}%` }}>
          <div className="font-semibold">{formatDate(hover, true)}</div>
          {series.map((s, i) => {
            const p = s.points.find((x) => x.date === hover);
            return p ? (
              <div key={s.name} className="flex items-center gap-1.5 text-mute">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color ?? SERIES_COLORS[i] }} />
                {s.name} : <span className="font-semibold text-ink">{format(p.value)}</span>
              </div>
            ) : null;
          })}
        </div>
      )}
    </div>
  );
}

export function BarChart({ data, format, height = 150, target, highlightLast }: {
  data: { label: string; value: number; title?: string }[]; format: (v: number) => string; height?: number;
  target?: number; highlightLast?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value), target ?? 0);
  const ticks = niceTicks(0, max, 3);
  const top = ticks[ticks.length - 1];
  const ih = height - PAD.t - PAD.b; const iw = W - PAD.l - PAD.r;
  const bw = iw / Math.max(1, data.length);
  const Y = (v: number) => PAD.t + (1 - v / top) * ih;
  return (
    <div className="relative select-none">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={Y(v)} y2={Y(v)} stroke="#232a37" />
            <text x={PAD.l - 6} y={Y(v) + 3.5} textAnchor="end" fontSize="10" fill="#8b95a7">{format(v)}</text>
          </g>
        ))}
        {target != null && <line x1={PAD.l} x2={W - PAD.r} y1={Y(target)} y2={Y(target)} stroke="#6cbcff" strokeOpacity=".6" strokeDasharray="3 4" />}
        {data.map((d, i) => {
          const x = PAD.l + i * bw + bw * 0.18;
          const w = bw * 0.64;
          const y = Y(d.value);
          const h = Math.max(0, Y(0) - y);
          const strong = hover === i || (highlightLast && i === data.length - 1);
          return (
            <g key={i} onPointerDown={() => setHover(i)} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <rect x={PAD.l + i * bw} y={PAD.t} width={bw} height={ih} fill="transparent" />
              {h > 0 && <path d={`M${x},${Y(0)} V${y + Math.min(4, h)} Q${x},${y} ${x + Math.min(4, w / 2)},${y} H${x + w - Math.min(4, w / 2)} Q${x + w},${y} ${x + w},${y + Math.min(4, h)} V${Y(0)}Z`}
                fill={strong ? '#2f7cf6' : 'rgba(47,124,246,.55)'} />}
              {(data.length <= 8 || i % Math.ceil(data.length / 6) === 0 || i === data.length - 1) && (
                <text x={PAD.l + i * bw + bw / 2} y={height - 8} textAnchor="middle" fontSize="10" fill="#8b95a7">{d.label}</text>
              )}
            </g>
          );
        })}
      </svg>
      {hover != null && data[hover] && (
        <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-raised/95 px-2.5 py-1.5 text-xs shadow-card"
          style={{ left: `${Math.min(68, Math.max(2, ((PAD.l + hover * bw) / W) * 100 - 10))}%` }}>
          <div className="text-mute">{data[hover].title ?? data[hover].label}</div>
          <div className="font-semibold">{format(data[hover].value)}</div>
        </div>
      )}
    </div>
  );
}
