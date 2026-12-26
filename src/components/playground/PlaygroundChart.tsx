import { LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer } from 'recharts';
import { BENCHMARK, type Point } from '../../engine/playground';
import { t, usd } from '../../i18n';

const whole = (v: number) => usd(v, { maximumFractionDigits: 0 });
const TICK = { fontSize: 11, fill: '#5F676A' };

export function PlaygroundChart({ points }: { points: Point[] }) {
  // A single day has no line to draw, only two dots.
  const dot = points.length === 1;
  return (
    <div style={{ height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#EEF0ED" />
          <XAxis dataKey="date" tick={TICK} tickFormatter={d => String(d).slice(5)} axisLine={{ stroke: '#B9C1BC' }} tickLine={false} minTickGap={24} />
          <YAxis tick={TICK} tickFormatter={v => whole(Number(v))} axisLine={false} tickLine={false} width={64} domain={['auto', 'auto']} />
          <Tooltip formatter={value => usd(Number(value))} contentStyle={{ fontSize: 12, background: '#FFFFFF', border: '1px solid #E6E8E5', borderRadius: 10 }} />
          <Legend wrapperStyle={{ fontSize: 12 }} formatter={name => <span style={{ color: 'var(--text)' }}>{name}</span>} />
          <Line dataKey="playground" name={t().playground.chartMine} stroke="#6D3BBF" strokeWidth={2} dot={dot} isAnimationActive={false} />
          <Line dataKey="voo" name={t().playground.chartVoo(BENCHMARK)} stroke="#B85C00" strokeWidth={2} dot={dot} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
