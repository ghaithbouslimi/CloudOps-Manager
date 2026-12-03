'use client';
export type Metric = { id: string; cpuPercent: number; ramPercent: number; available: boolean; recordedAt: string };
export function MetricChart({ items }: { items: Metric[] }) {
  const sorted = [...items].sort((a,b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  const points = (key: 'cpuPercent' | 'ramPercent') => sorted.map((m,i) => `${48 + i * 832 / Math.max(1, sorted.length-1)},${220 - m[key]*1.9}`).join(' ');
  if (!items.length) return <div className="empty chart-empty"><span className="empty-symbol">⌁</span><h3>No measurements yet</h3><p>The simulator will publish samples here. A missing sample is not an available server.</p></div>;
  return <div className="chart"><div className="chart-key"><span><i className="dot teal" />CPU (%)</span><span><i className="dot blue" />RAM (%)</span><span className="muted">Simulated data</span></div><svg viewBox="0 0 920 270" role="img" aria-label={`CPU and RAM percentages over ${sorted.length} measurements. Latest CPU ${sorted.at(-1)?.cpuPercent} percent, RAM ${sorted.at(-1)?.ramPercent} percent.`}>
    {[0,25,50,75,100].map(v => <g key={v}><line x1="48" x2="880" y1={220-v*1.9} y2={220-v*1.9} stroke="#e6ebf0" /><text x="33" y={224-v*1.9} textAnchor="end">{v}%</text></g>)}
    <polyline points={points('ramPercent')} fill="none" stroke="#6583e7" strokeWidth="3" strokeLinejoin="round" />
    <polyline points={points('cpuPercent')} fill="none" stroke="#0d9488" strokeWidth="3" strokeLinejoin="round" />
    {sorted.length === 1 && <><circle cx="48" cy={220-sorted[0].cpuPercent*1.9} r="4" fill="#0d9488"/><circle cx="48" cy={220-sorted[0].ramPercent*1.9} r="4" fill="#6583e7"/></>}
    <text x="48" y="252">{new Date(sorted[0].recordedAt).toLocaleTimeString()}</text><text x="880" y="252" textAnchor="end">{new Date(sorted.at(-1)!.recordedAt).toLocaleTimeString()}</text>
  </svg></div>;
}
