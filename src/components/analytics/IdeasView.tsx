import { useEffect, useReducer, useState } from 'react';
import type { Holding, Position, UserProfile, WatchItem } from '../../types';
import { buddyAccess } from '../../engine/buddyChat';
import { isProfileBlank } from '../../engine/buddyContext';
import { localISODate } from '../../engine/earnings';
import { FUNDS, SECTORS, isCompany } from '../../engine/health';
import { IDEAS_PER_DAY, beforeAfter, buildIdeaRequest, cashSummary, holdingsKey, ideaScope, isAutoRefreshDue, sectorShares, setsLeft } from '../../engine/ideas';
import { useIndustries } from '../../hooks/useIndustries';
import { fetchIdeas, ideaErrorText, pendingIdeas } from '../../services/ideas';
import { giveIdeasConsent, hasIdeasConsent, loadIdeaAsks, loadIdeas, loadIdeasProfile, saveIdeasProfile } from '../../storage/ideasStorage';
import { useVaultController } from '../../vault/VaultContext';
import { IdeaCard } from './IdeaCard';
import { IdeaRecord } from './IdeaRecord';
import { locale, sectorName, t, usd } from '../../i18n';

interface Props {
  holdings: Holding[];
  /** Every account, cash included, whatever the page is filtered to. */
  positions: Position[];
  /** The account selected in the side menu, with its own positions weighted within it; null for all accounts. */
  selected: { account: string; positions: Position[] } | null;
  profile: UserProfile;
  accounts: string[];
  demo: boolean;
  finnhubKey: string | null;
  hasMarketData: boolean;
  watchItems: WatchItem[];
  onWatch: (ticker: string) => void;
  onAsk: (ticker: string, button: HTMLElement) => void;
  onEditProfile: () => void;
  onTry: (ticker: string) => void;
  onUpdateCash: () => void;
}

const pct = (v: number) => `${v.toFixed(1)}%`;
const sectorLabel = (s: string) => (s === 'best' ? t().ideas.bestFit : s === 'funds' ? t().ideas.funds : sectorName(s));
const DIM: React.CSSProperties = { margin: 0, fontSize: '13px', color: 'var(--text-dim)' };
const CARD: React.CSSProperties = { padding: '16px 20px' };
const H2: React.CSSProperties = { margin: '0 0 8px', fontSize: '16px' };

export function IdeasView({ holdings: allHoldings, positions: allPositions, selected, profile, accounts: allAccounts, demo, finnhubKey, hasMarketData, watchItems, onWatch, onAsk, onEditProfile, onTry, onUpdateCash }: Props) {
  const vault = useVaultController();
  const access = buddyAccess(vault.phase.kind);
  const [showAll, setShowAll] = useState(false);
  const account = selected && !showAll ? selected.account : null;
  const positions = account === null ? allPositions : selected!.positions;
  const holdings = account === null ? allHoldings : allHoldings.filter(h => h.account === account);
  // One account's ideas send only its own profile section.
  const accounts = account === null ? allAccounts : [account];
  const scope = ideaScope(account);
  const oneAccount = account !== null;
  const { industries, loading: sectorsLoading } = useIndustries(allPositions.filter(isCompany).map(p => p.ticker), finnhubKey, hasMarketData);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const [consent, setConsent] = useState(hasIdeasConsent);
  const [useProfileText, setUseProfileText] = useState(loadIdeasProfile);
  // "Look for" as picked, per scope; until then, what that scope's ideas were asked for.
  const [picked, setPicked] = useState<Record<string, string>>({});
  const sector = picked[scope] ?? loadIdeas(scope).set?.sector ?? 'best';
  const [share, setShare] = useState(100);

  const cash = cashSummary(positions);
  const moved = (cash.pct * share) / 100;
  const { set, tried } = loadIdeas(scope);
  const day = localISODate();
  const key = holdingsKey(holdings);
  const canAsk = !demo && access === 'member' && cash.value > 0 && consent;
  const due = canAsk && !sectorsLoading && isAutoRefreshDue(account, tried, day, key);
  const inFlight = pendingIdeas();
  const busy = due || inFlight !== null;
  const looking = due || inFlight?.scope === scope;

  const ask = () => fetchIdeas(
    buildIdeaRequest(positions, industries, sector, useProfileText ? { profile, accounts } : null), scope, day, key,
  ).then(rerender);

  useEffect(() => {
    if (inFlight) void inFlight.done.then(rerender);
    else if (due) void ask();
    // Only a due set starts one (after any request on its way); a new sector or profile choice waits for the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due, inFlight]);

  const profileChoice = isProfileBlank(profile, accounts) ? (
    <button className="link-btn" onClick={onEditProfile}>{t().ideas.addProfile}</button>
  ) : (
    <label style={{ display: 'inline-flex', gap: '8px', alignItems: 'center', fontSize: '13px' }}>
      <input type="checkbox" checked={useProfileText} onChange={e => { setUseProfileText(e.target.checked); saveIdeasProfile(e.target.checked); }} />
      {t().ideas.useProfile}
      <span style={{ color: 'var(--text-dim)' }}>{t().common.sentAsWritten}</span>
    </label>
  );

  function locked() {
    if (demo) return <p>{t().ideas.demo}</p>;
    if (access !== 'member') {
      const text = t().ideas.locked[access];
      return (
        <>
          <p>{text}</p>
          {access === 'sign-in' && <button className="btn btn-primary" onClick={() => { void vault.signIn(); }}>{t().common.signIn}</button>}
        </>
      );
    }
    if (cash.value === 0) return <p>{t().ideas.noCash}</p>;
    return null;
  }
  const lock = locked();

  return (
    <>
      <IdeaRecord demo={demo} access={access} />

      {selected && (
        <div role="group" aria-label={t().ideas.scope} className="segmented" style={{ alignSelf: 'flex-start', maxWidth: '100%', border: '1px solid var(--border)' }}>
          {[true, false].map(all => (
            <button key={String(all)} aria-pressed={oneAccount !== all} onClick={() => setShowAll(all)} style={{ flex: '1 1 auto', minWidth: 0, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
              {all ? t().common.allAccounts : t().ideas.thisAccount(selected.account)}
            </button>
          ))}
        </div>
      )}

      <section className="card" style={CARD}>
        <h2 style={H2}>{t().ideas.cashWaiting(pct(cash.pct))}</h2>
        {cash.accounts.length === 0 ? <p style={DIM}>{t().ideas.noneAnywhere}</p> : (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {cash.accounts.map(a => (
              <li key={a.account} style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', padding: '4px 0' }}>
                <span>{a.account}</span><span><strong>{usd(a.value)}</strong> · {oneAccount ? t().ideas.ofAccount(pct(a.pct)) : t().holdings.ofPortfolio(pct(a.pct))}</span>
              </li>
            ))}
          </ul>
        )}
        <p style={{ ...DIM, marginTop: '6px' }}>{oneAccount ? t().ideas.oneAccountOnly : t().ideas.allTogether}</p>
        <button className="btn btn-sm" style={{ marginTop: '10px' }} onClick={onUpdateCash}>{t().cash.update}</button>
      </section>

      <section className="card" style={CARD}>
        <h2 style={H2}>{t().ideas.sectors}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: '4px 28px' }}>
          {sectorShares(positions, industries).map(s => (
            <div key={s.sector} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span>{sectorName(s.sector)}</span>
              <span style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                {s.state && <span className="chip" style={s.state === 'crowded' ? { background: 'var(--warn-dim)', color: 'var(--warn)' } : undefined}>{t().ideas.state[s.state]}</span>}
                <strong>{pct(s.pct)}</strong>
              </span>
            </div>
          ))}
        </div>
        <p style={{ ...DIM, marginTop: '8px' }}>
          {sectorsLoading ? t().ideas.loadingSectors : t().ideas.fundsNotBroken(pct(beforeAfter(FUNDS, positions, industries, 0).before), oneAccount)}
        </p>
      </section>

      <section className="card" style={CARD}>
        <h2 style={H2}>{t().ideas.title}</h2>
        {lock ?? (!consent ? (
          <>
            <p style={{ marginTop: 0 }}>
              {t().ideas.consent}
            </p>
            {profileChoice}
            <div style={{ marginTop: '12px' }}>
              <button className="btn btn-primary" onClick={() => { giveIdeasConsent(); setConsent(true); }}>{t().ideas.show}</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '12px 20px' }}>
              <label>
                <span className="field-label">{t().ideas.lookFor}</span>
                <select className="field" value={sector} onChange={e => setPicked({ ...picked, [scope]: e.target.value })}>
                  {['best', 'funds', ...SECTORS].map(s => <option key={s} value={s}>{sectorLabel(s)}</option>)}
                </select>
              </label>
              <label style={{ flex: '1 1 220px' }}>
                <span className="field-label">{t().ideas.cashToUse(share, usd((cash.value * share) / 100))}</span>
                <input type="range" min={0} max={100} step={5} value={share} onChange={e => setShare(Number(e.target.value))} style={{ width: '100%', minHeight: '40px', accentColor: 'var(--accent)' }} />
              </label>
              <button className="btn btn-primary" disabled={busy || sectorsLoading} onClick={() => { void ask(); rerender(); }}>
                {tried?.error ? t().common.retry : oneAccount && !set ? t().ideas.getForAccount : t().ideas.newIdeas}
              </button>
            </div>
            <div style={{ marginTop: '8px' }}>{profileChoice}</div>
            <p style={{ ...DIM, marginTop: '8px' }}>{t().ideas.setsLeft(setsLeft(loadIdeaAsks()), IDEAS_PER_DAY)}</p>
            {looking && <p role="status" style={{ ...DIM, marginTop: '10px' }}>{t().ideas.looking}</p>}
            {!looking && tried?.error && <p role="alert" style={{ margin: '10px 0 0', color: 'var(--loss)' }}>{ideaErrorText(tried.error)}</p>}
            {set && <p style={{ ...DIM, marginTop: '10px' }}>{t().ideas.from(sectorLabel(set.sector), new Date(set.at).toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' }))}</p>}
          </>
        ))}
        <p style={{ ...DIM, marginTop: '12px' }}>
          {t().ideas.disclaimer}
        </p>
      </section>

      {!lock && consent && set && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(420px, 100%), 1fr))', gap: '16px' }}>
          {set.ideas.map(idea => (
            <IdeaCard
              key={idea.ticker}
              idea={idea}
              change={beforeAfter(idea.sector, positions, industries, moved)}
              held={allPositions.some(p => p.ticker === idea.ticker)}
              oneAccount={oneAccount}
              watchItems={watchItems}
              finnhubKey={finnhubKey}
              onWatch={onWatch}
              onAsk={onAsk}
              onTry={onTry}
            />
          ))}
        </div>
      )}
    </>
  );
}
