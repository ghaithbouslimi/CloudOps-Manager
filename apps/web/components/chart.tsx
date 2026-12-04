'use client';
import { useId } from 'react';
import { Icon } from './icons';
export type Metric = { id: string; cpuPercent: number; ramPercent: number; available: boolean; recordedAt: string };
const LEFT = 48, RIGHT = 880, BASE = 220, SCALE = 1.9, TOP = BASE - 100 * SCALE;
type Point = [number, number];
// Catmull-Rom spline converted to cubic Béziers; control points are clamped so curves never overshoot 0–100%.
function smoothPath(pts: Point[]) {
  if (pts.length < 2) return '';
  const clamp = (y: number) => Math.min(BASE, Math.max(TOP, y));
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, clamp(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, clamp(p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
export function MetricChart({ items }: { items: Metric[] }) {
  const id = useId().replace(/:/g, '');
  const sorted = [...items].sort((a,b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  const points = (key: 'cpuPercent' | 'ramPercent'): Point[] => sorted.map((m,i) => [LEFT + i * (RIGHT - LEFT) / Math.max(1, sorted.length-1), BASE - m[key]*SCALE]);
  if (!items.length) return <div className="empty chart-empty"><span className="empty-symbol"><Icon name="monitoring" size={26}/></span><h3>No measurements yet</h3><p>The simulator will publish samples here. A missing sample is not an available server.</p></div>;
  // Thinner lines when there are many samples, so a busy 24h/7d history stays readable.
  const stroke = sorted.length > 150 ? 1.4 : sorted.length > 60 ? 2 : 2.6;
  const series = [{ key: 'ramPercent' as const, color: '#6c7ff2', name: 'ram' }, { key: 'cpuPercent' as const, color: '#0fa597', name: 'cpu' }];
  return <div className="chart"><div className="chart-key"><span><i className="dot teal" />CPU (%)</span><span><i className="dot blue" />RAM (%)</span><span className="muted"><i className="dot teal live" />Simulated data</span></div><svg viewBox="0 0 920 270" role="img" aria-label={`CPU and RAM percentages over ${sorted.length} measurements. Latest CPU ${sorted.at(-1)?.cpuPercent} percent, RAM ${sorted.at(-1)?.ramPercent} percent.`}>
    <defs>{series.map(s => <linearGradient key={s.name} id={`${id}-${s.name}`} x1="0" x2="0" y1="0" y2="1"><stop className={`stop-${s.name}`} offset="0%" stopColor={s.color} stopOpacity=".3"/><stop className={`stop-${s.name}`} offset="100%" stopColor={s.color} stopOpacity="0"/></linearGradient>)}</defs>
    {[0,25,50,75,100].map(v => <g key={v}><line className="chart-grid" x1={LEFT} x2={RIGHT} y1={BASE-v*SCALE} y2={BASE-v*SCALE} stroke="#e8edf3" strokeDasharray={v ? '4 6' : undefined} /><text x="33" y={224-v*SCALE} textAnchor="end">{v}%</text></g>)}
    {series.map(s => { const pts = points(s.key); const line = smoothPath(pts); const last = pts.at(-1)!; return <g key={s.name}>
      {line && <path className="chart-area" d={`${line} L${last[0]},${BASE} L${pts[0][0]},${BASE} Z`} fill={`url(#${id}-${s.name})`} />}
      {line && <path className={`chart-line line-${s.name}`} d={line} pathLength={1} fill="none" stroke={s.color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />}
      <circle className={`chart-pulse fill-${s.name}`} cx={last[0]} cy={last[1]} r="5" fill={s.color} />
      <circle className={`chart-dot line-${s.name}`} cx={last[0]} cy={last[1]} r="4.5" fill="#fff" stroke={s.color} strokeWidth="2.5" />
    </g>; })}
    <text x={LEFT} y="252">{new Date(sorted[0].recordedAt).toLocaleTimeString()}</text><text x={RIGHT} y="252" textAnchor="end">{new Date(sorted.at(-1)!.recordedAt).toLocaleTimeString()}</text>
  </svg></div>;
}
