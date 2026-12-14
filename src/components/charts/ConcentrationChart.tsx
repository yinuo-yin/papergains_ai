import { PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import type { SectorWeight } from '../../types';

interface Props {
  sectorWeights: SectorWeight[];
}

const CASH_COLOR = '#B8B0A4'; // warm neutral gray — always used for Cash

// Fixed color per sector, so a sector keeps its color when weights change.
// Every sector gets a clearly different hue; the legend names each slice and its %.
const SECTOR_COLORS: Record<string, string> = {
  'Tech / Software':    '#1D6FE0', // blue
  'Tech / Semis':       '#0E9F9A', // teal
  'Tech ETF':           '#1E2F6B', // navy
  'Broad Market ETF':   '#7C3AED', // purple
  'Dividend ETF':       '#B91C1C', // dark red
  'Healthcare':         '#EC4899', // pink
  'Financials':         '#1A9E3F', // green
  'Consumer':           '#F97316', // orange
  'Industrials':        '#EAB308', // yellow
  'Energy / Materials': '#8D5A2B', // brown
  'Other':              '#6B7280', // gray
};

// For sector names not in the map (e.g. added to sectorMap later)
const FALLBACK = ['#E24D8B', '#00A888', '#9C755F', '#4E5D6C'];

function sectorColor(name: string, unknownIndex: number): string {
  if (name === 'Cash') return CASH_COLOR;
  return SECTOR_COLORS[name] ?? FALLBACK[unknownIndex % FALLBACK.length];
}

interface TooltipPayload {
  name: string;
  value: number;
}

function CustomTooltip({ active, payload }: { active?: boolean; payload?: { name: string; value: number; payload: TooltipPayload }[] }) {
  if (!active || !payload?.length) return null;
  const { name, value } = payload[0];
  return (
    <div
      style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        borderRadius: '6px',
        padding: '8px 12px',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.78rem',
        color: 'var(--text-bright)',
      }}
    >
      <div style={{ color: 'var(--text-dim)', marginBottom: '4px', fontSize: '0.7rem' }}>{name}</div>
      <div>{value.toFixed(1)}%</div>
    </div>
  );
}

function CustomLegend({ payload }: { payload?: { value: string; color: string; payload?: { value?: number } }[] }) {
  if (!payload) return null;
  return (
    <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
      {payload.map((entry, i) => (
        <li key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '2px',
              background: entry.color,
              flexShrink: 0,
            }}
          />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text)' }}>
            {entry.value}
          </span>
          {entry.payload?.value != null && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-dim)', marginLeft: 'auto', paddingLeft: '12px' }}>
              {entry.payload.value.toFixed(1)}%
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ConcentrationChart({ sectorWeights }: Props) {
  if (sectorWeights.length === 0) {
    return (
      <div
        style={{
          height: '220px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-dim)',
          fontSize: '0.8rem',
        }}
      >
        No data
      </div>
    );
  }

  // Sort: Cash always last so the named sectors get the vivid palette colors
  const sorted = [...sectorWeights].sort((a, b) => {
    if (a.sector === 'Cash') return 1;
    if (b.sector === 'Cash') return -1;
    return b.weightPct - a.weightPct;
  });
  let unknown = 0;
  const data = sorted.map(sw => ({
    name: sw.sector,
    value: sw.weightPct,
    color: sectorColor(sw.sector, SECTOR_COLORS[sw.sector] || sw.sector === 'Cash' ? 0 : unknown++),
  }));

  return (
    <div>
      <p
        style={{
          fontSize: '0.65rem',
          color: 'var(--text-dim)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginBottom: '12px',
        }}
      >
        Sector Concentration
      </p>
      <PieChart width={420} height={240}>
        <Pie
          data={data}
          cx={110}
          cy={110}
          innerRadius={65}
          outerRadius={100}
          paddingAngle={2}
          dataKey="value"
          isAnimationActive={false}
        >
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.color} strokeWidth={0} />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
        <Legend
          layout="vertical"
          align="right"
          verticalAlign="middle"
          content={<CustomLegend />}
        />
      </PieChart>
    </div>
  );
}
