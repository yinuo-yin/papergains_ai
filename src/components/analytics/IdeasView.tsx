import { useEffect, useReducer, useState } from 'react';
import type { Holding, Position, UserProfile, WatchItem } from '../../types';
import { buddyAccess } from '../../engine/buddyChat';
import { isProfileBlank } from '../../engine/buddyContext';
import { localISODate } from '../../engine/earnings';
import { FUNDS, SECTORS, isCompany } from '../../engine/health';
import { beforeAfter, buildIdeaRequest, cashSummary, holdingsKey, isRefreshDue, sectorShares } from '../../engine/ideas';
import { useIndustries } from '../../hooks/useIndustries';
import { fetchIdeas, pendingIdeas } from '../../services/ideas';
import { giveIdeasConsent, hasIdeasConsent, loadIdeas, loadIdeasProfile, saveIdeasProfile } from '../../storage/ideasStorage';
import { useVaultController } from '../../vault/VaultContext';
import { IdeaCard } from './IdeaCard';

interface Props {
  holdings: Holding[];
  /** Every account, cash included, whatever the page is filtered to. */
  positions: Position[];
  profile: UserProfile;
  accounts: string[];
  demo: boolean;
  finnhubKey: string | null;
  hasMarketData: boolean;
  watchItems: WatchItem[];
  onWatch: (ticker: string) => void;
  onAsk: (ticker: string, button: HTMLElement) => void;
  onEditProfile: () => void;
}

const pct = (v: number) => `${v.toFixed(1)}%`;
const dollars = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const sectorLabel = (s: string) => (s === 'best' ? 'Best fit for me' : s === 'funds' ? 'Broad funds' : s);
const DIM: React.CSSProperties = { margin: 0, fontSize: '13px', color: 'var(--text-dim)' };
const CARD: React.CSSProperties = { padding: '16px 20px' };
const H2: React.CSSProperties = { margin: '0 0 8px', fontSize: '16px' };

export function IdeasView({ holdings, positions, profile, accounts, demo, finnhubKey, hasMarketData, watchItems, onWatch, onAsk, onEditProfile }: Props) {
  const vault = useVaultController();
  const access = buddyAccess(vault.phase.kind);
  const { industries, loading: sectorsLoading } = useIndustries(positions.filter(isCompany).map(p => p.ticker), finnhubKey, hasMarketData);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [consent, setConsent] = useState(hasIdeasConsent);
  const [useProfileText, setUseProfileText] = useState(loadIdeasProfile);
  const [sector, setSector] = useState(() => loadIdeas().set?.sector ?? 'best');
  const [share, setShare] = useState(100);

  const cash = cashSummary(positions);
  const moved = (cash.pct * share) / 100;
  const { set, tried } = loadIdeas();
  const day = localISODate();
  const key = holdingsKey(holdings);
  const canAsk = !demo && access === 'member' && cash.value > 0 && consent;
  const due = canAsk && !sectorsLoading && isRefreshDue(tried, day, key);
  const inFlight = pendingIdeas();
  const busy = due || inFlight !== null;

  const ask = () => fetchIdeas(
    buildIdeaRequest(positions, industries, sector, useProfileText ? { profile, accounts } : null), day, key,
  ).then(rerender);

  useEffect(() => {
    if (inFlight) void inFlight.then(rerender);
    else if (due) void ask();
    // Only a due set starts one (after any request on its way); a new sector or profile choice waits for the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due, inFlight]);

  const profileChoice = isProfileBlank(profile, accounts) ? (
    <button className="link-btn" onClick={onEditProfile}>Add your investment profile</button>
  ) : (
    <label style={{ display: 'inline-flex', gap: '8px', alignItems: 'center', fontSize: '13px' }}>
      <input type="checkbox" checked={useProfileText} onChange={e => { setUseProfileText(e.target.checked); saveIdeasProfile(e.target.checked); }} />
      Also use my profile text
      <span style={{ color: 'var(--text-dim)' }}>Sent as you wrote it.</span>
    </label>
  );

  function locked() {
    if (demo) return <p>This is the demo, so no ideas are asked for and nothing is sent. Clear the demo and add your own holdings to get ideas.</p>;
    if (access !== 'member') {
      const text = {
        'sign-in': 'Sign in as an invited member to get ideas.',
        invite: 'Ideas are for invited members. Ask the owner for an invitation.',
        unlock: 'Finish unlocking your vault to get ideas.',
        off: "Ideas aren't set up on this copy of the app (sign-in is not configured).",
      }[access];
      return (
        <>
          <p>{text}</p>
          {access === 'sign-in' && <button className="btn btn-primary" onClick={() => { void vault.signIn(); }}>Sign in</button>}
        </>
      );
    }
    if (cash.value === 0) return <p>No cash is recorded. To add it, use Record buy/sell: choose Buy, ticker CASH, put the amount under shares and leave the price empty.</p>;
    return null;
  }
  const lock = locked();

  return (
    <>
      <section className="card" style={CARD}>
        <h2 style={H2}>Cash waiting · {pct(cash.pct)}</h2>
        {cash.accounts.length === 0 ? <p style={DIM}>None in any account.</p> : (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {cash.accounts.map(a => (
              <li key={a.account} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '4px 0' }}>
                <span>{a.account}</span><span><strong>{dollars(a.value)}</strong> · {pct(a.pct)} of portfolio</span>
              </li>
            ))}
          </ul>
        )}
        <p style={{ ...DIM, marginTop: '6px' }}>All accounts together.</p>
      </section>

      <section className="card" style={CARD}>
        <h2 style={H2}>Sectors</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: '4px 28px' }}>
          {sectorShares(positions, industries).map(s => (
            <div key={s.sector} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span>{s.sector}</span>
              <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                {s.state && <span className="chip" style={s.state === 'crowded' ? { background: 'var(--warn-dim)', color: 'var(--warn)' } : undefined}>{s.state}</span>}
                <strong>{pct(s.pct)}</strong>
              </span>
            </div>
          ))}
        </div>
        <p style={{ ...DIM, marginTop: '8px' }}>
          {sectorsLoading ? 'Loading company sectors…' : `Funds are not broken down: ${pct(beforeAfter(FUNDS, positions, industries, 0).before)} of your portfolio.`}
        </p>
      </section>

      <section className="card" style={CARD}>
        <h2 style={H2}>Ideas to research</h2>
        {lock ?? (!consent ? (
          <>
            <p style={{ marginTop: 0 }}>
              To suggest ideas, Anthropic's Claude is sent your cash and sector percentages, the tickers you hold with their percentages, a list of
              candidates and the sector you ask for. Never dollar amounts, share counts, account names or who you are. A new set is asked for when
              you first open Ideas each day and after your holdings change.
            </p>
            {profileChoice}
            <div style={{ marginTop: '12px' }}>
              <button className="btn btn-primary" onClick={() => { giveIdeasConsent(); setConsent(true); }}>I understand, show ideas</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '12px 20px' }}>
              <label>
                <span className="field-label">Look for</span>
                <select className="field" value={sector} onChange={e => setSector(e.target.value)}>
                  {['best', 'funds', ...SECTORS].map(s => <option key={s} value={s}>{sectorLabel(s)}</option>)}
                </select>
              </label>
              <label style={{ flex: '1 1 220px' }}>
                <span className="field-label">Cash to use: {share}% ({dollars((cash.value * share) / 100)})</span>
                <input type="range" min={0} max={100} step={5} value={share} onChange={e => setShare(Number(e.target.value))} style={{ width: '100%', minHeight: '40px', accentColor: 'var(--accent)' }} />
              </label>
              <button className="btn btn-primary" disabled={busy || sectorsLoading} onClick={() => { void ask(); rerender(); }}>
                {tried?.error ? 'Retry' : 'New ideas'}
              </button>
            </div>
            <div style={{ marginTop: '8px' }}>{profileChoice}</div>
            {busy && <p role="status" style={{ ...DIM, marginTop: '10px' }}>Looking for ideas…</p>}
            {!busy && tried?.error && <p role="alert" style={{ margin: '10px 0 0', color: 'var(--loss)' }}>{tried.error}</p>}
            {set && <p style={{ ...DIM, marginTop: '10px' }}>{sectorLabel(set.sector)} · from {new Date(set.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</p>}
          </>
        ))}
        <p style={{ ...DIM, marginTop: '12px' }}>
          Ideas to research, not financial advice. The reasons are written by AI from general knowledge and may be out of date. Ideas come from a
          list of large companies and broad funds.
        </p>
      </section>

      {!lock && consent && set && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(420px, 100%), 1fr))', gap: '16px' }}>
          {set.ideas.map(idea => (
            <IdeaCard
              key={idea.ticker}
              idea={idea}
              change={beforeAfter(idea.sector, positions, industries, moved)}
              held={positions.some(p => p.ticker === idea.ticker)}
              watchItems={watchItems}
              finnhubKey={finnhubKey}
              onWatch={onWatch}
              onAsk={onAsk}
            />
          ))}
        </div>
      )}
    </>
  );
}
