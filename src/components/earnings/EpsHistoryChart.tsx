import { BarChart, Bar, XAxis, YAxis, Tooltip, Cell, ReferenceLine, ResponsiveContainer } from 'recharts';
import type { EpsQuarter } from '../../types';
import { formatEps, formatPct } from '../../engine/earnings';

/** Reported EPS vs consensus for the last few quarters. Actual bars are green on a beat, red on a miss. */
export function EpsHistoryChart({ history }: { history: EpsQuarter[] }) {
  const data = history.map(q => ({
    label: `Q${q.quarter} ’${String(q.year).slice(-2)}`,
    estimate: q.estimate,
    actual: q.actual,
    surprisePct: q.surprisePct,
    beat: q.actual != null && q.estimate != null ? q.actual >= q.estimate : null,
  }));

  if (data.length === 0) {
    return <p style={{ fontSize: '13px', color: 'var(--text-dim)', margin: 0 }}>No EPS history available.</p>;
  }

  const hasNegative = data.some(d => (d.actual ?? 0) < 0 || (d.estimate ?? 0) < 0);

  return (
    <div>
      <div style={{ height: 160 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5F676A' }} axisLine={{ stroke: '#B9C1BC' }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#5F676A' }} axisLine={false} tickLine={false} width={44} tickFormatter={v => `$${Number(v).toFixed(2)}`} />
            {hasNegative && <ReferenceLine y={0} stroke="#B9C1BC" />}
            <Tooltip
              cursor={{ fill: 'rgba(0,0,0,0.04)' }}
              contentStyle={{ fontSize: 12, background: '#FFFFFF', border: '1px solid #E6E8E5', borderRadius: 10 }}
              formatter={(value, name) => [formatEps(value as number | null), name === 'estimate' ? 'Consensus' : 'Reported']}
              labelFormatter={(label, payload) => {
                const s = payload?.[0]?.payload?.surprisePct as number | null | undefined;
                return s != null ? `${label} · surprise ${formatPct(s)}` : String(label);
              }}
            />
            <Bar dataKey="estimate" fill="#B9C1BC" radius={[2, 2, 0, 0]} maxBarSize={22} />
            <Bar dataKey="actual" radius={[2, 2, 0, 0]} maxBarSize={22}>
              {data.map((d, i) => (
                <Cell key={i} fill={d.beat == null ? '#5F676A' : d.beat ? '#2F7A1F' : '#C2392B'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div style={{ display: 'flex', gap: '14px', fontSize: '12px', color: 'var(--text-dim)', marginTop: '4px' }}>
        <span><Swatch color="#B9C1BC" /> Consensus</span>
        <span><Swatch color="#2F7A1F" /> Reported (beat)</span>
        <span><Swatch color="#C2392B" /> Reported (miss)</span>
      </div>
      <div style={{ display: 'flex', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
        {data.map(d => (
          <span key={d.label} style={{ fontSize: '12.5px', color: d.surprisePct == null ? 'var(--text-dim)' : d.surprisePct >= 0 ? 'var(--gain)' : 'var(--loss)' }}>
            {d.label} {formatPct(d.surprisePct)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Swatch({ color }: { color: string }) {
  return <span style={{ display: 'inline-block', width: 8, height: 8, background: color, borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />;
}
