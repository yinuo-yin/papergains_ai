const BROKERS = [
  { name: 'Fidelity',   url: 'https://digital.fidelity.com/ftgw/digital/portfolio/positions' },
  { name: 'Schwab',     url: 'https://client.schwab.com/app/accounts/positions' },
  { name: 'Vanguard',   url: 'https://investor.vanguard.com/investor-resources-education/portfolio-holdings' },
  { name: 'Robinhood',  url: 'https://robinhood.com/account/history' },
];

export function BrokerLinks() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
      <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>Open your broker:</span>
      {BROKERS.map((b, i) => (
        <span key={b.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <a
            href={b.url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: '13px',
              color: 'var(--accent)',
              textDecoration: 'none',
            }}
            onMouseEnter={e => ((e.target as HTMLElement).style.textDecoration = 'underline')}
            onMouseLeave={e => ((e.target as HTMLElement).style.textDecoration = 'none')}
          >
            {b.name} ↗
          </a>
          {i < BROKERS.length - 1 && (
            <span style={{ color: 'var(--border)', fontSize: '12px' }}>·</span>
          )}
        </span>
      ))}
      <span style={{ flexBasis: '100%', fontSize: '13px', color: 'var(--text-dim)' }}>Robinhood and others: screenshot (invited members). Fidelity: screenshot or CSV. Or type them in.</span>
    </div>
  );
}
