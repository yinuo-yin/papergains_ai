# papergains — Progress Tracker

> **Historical.** The v1 build log, frozen at v1.0.0. The spec it tracked is [v1-design.md](v1-design.md).
> New work is tracked in [CHANGELOG.md](../CHANGELOG.md) and `docs/iterations/`.

---

## Status legend
- ✅ Done
- 🔧 In progress
- ⬜ Not started
- 🚫 Deferred / descoped

---

## Milestone 1 — Core scaffold (complete)

### Step 1 — Static skeleton + design system ✅
- React + Vite + TypeScript + Tailwind set up
- Design tokens: warm paper light mode (`FAF7F2` cream background, IBM Plex Mono + Fraunces fonts)
- Sidebar layout + DashboardHeader shell

### Step 2 — Data model + calc engine ✅
- `src/types/index.ts` — `Holding`, `Quote`, `Position`, `PortfolioSnapshot`, `SectorWeight`, `AccountWeight`
- `src/engine/calc.ts` — pure functions: `consolidateHoldings`, `computeSectorWeights`, `computeAccountWeights`, `computeConcentrationFlags`, `buildSnapshot`
- `src/engine/calc.test.ts` — unit tests
- `src/storage/portfolioStorage.ts` — localStorage persistence (namespaced under userId `"me"`)
- `src/data/sectorMap.ts` — static ticker→sector map (~40 tickers)
- `src/data/seed.ts` — fictional demo seed portfolio (Taxable + Roth IRA)
- `src/hooks/usePortfolio.ts` — top-level hook wiring all state + computed snapshots

### Step 3 — UI shell ✅
- `src/components/layout/Sidebar.tsx` — account switcher, per-account values
- `src/components/layout/DashboardHeader.tsx` — Total Value / Today P&L / Total Return metrics, concentration flags
- `src/components/holdings/HoldingsTable.tsx` — full holdings table with weight bars, gain/loss, account badges
- `src/components/charts/ConcentrationChart.tsx` — recharts donut with custom legend + tooltip
- `src/App.tsx` — wires all components; stacked layout (Holdings section → Analytics section)

### UI polish pass (2026-06-02) ✅
- Switched from dark theme → warm paper light mode (cream `#FAF7F2`, ink `#1E1A14`, teal accent `#0D8068`)
- Layout: Holdings and Analytics moved to separate full-width stacked sections (not side-by-side grid)
- Holdings table: sortable by any column (click header to toggle asc/desc, defaults to Value desc)

---

## Milestone 2 — Make it real

### Step 4 — Fidelity CSV importer ✅
- `src/parsers/fidelity.ts` — multi-account Fidelity positions CSV parser
  - Column mapping: Symbol → ticker, Quantity → shares, Average Cost Basis → costBasis, Current Value → marketValue, Description → name, Today's Gain/Loss → dayGainLoss
  - Skips: footer disclaimer rows, blank lines, `Pending Activity`, zero-value rows
  - Cash detection: SPAXX** / CORE** → `assetType: 'cash'`, treated as $1/share
  - Account number masking at parse time (raw number never stored)
  - Asset type heuristic: ETF/INDEX/IDX in description → `etf`; `**` suffix → `cash`; else `stock`
- `src/components/import/EmptyState.tsx` — first-run landing screen, two CTAs (Import / Add manually disabled)
- `src/components/import/ImportModal.tsx` — 4-step modal: Upload → Select accounts → Confirm overwrite → Done
  - Drag-and-drop or file browse
  - Per-account editable name field, masked account number, ticker preview badges
  - "will update" badge on accounts that already exist in portfolio
  - Explicit confirm step when re-importing would overwrite existing data
- `↻ Update CSV` button in holdings header opens same modal from the dashboard
- Global `excludeCash` toggle in header filters table + chart + flags + sidebar simultaneously

### Step 4c — Broker quick-links + clear data UI ✅

**Broker quick-links (§4.2.0)**
- Add a compact pill-link row to `ImportModal` (below the drop zone) and to `EmptyState` (below the CTA buttons)
- Static links — Fidelity, Schwab, Vanguard, Robinhood — open in new tab; no API or OAuth
- `ImportModal`: place between the drop zone and the how-to-export hint

**Clear data UI (§4.2.4)**
- `src/storage/portfolioStorage.ts`: add `clearAccount(name: string)` helper alongside existing `clearAll()`
- Sidebar: kebab / long-press menu on each account item → "Clear account…" → confirmation dialog naming account + position count
- Sidebar footer settings area: "Clear all portfolio data…" → prominent confirmation dialog; on confirm, resets holdings + quotes + profile + dry powder → app transitions to EmptyState
- Both actions require two-step confirmation (no undo)

### Step 4b — Cash handling at first import (three-way choice) ✅
Enhancement to the existing import flow. At confirm step in `ImportModal`, show a cash-handling picker before the user finalizes:
- **(a) Import cash as-is** — current default behavior; show/hide toggle still available post-import
- **(b) Exclude entirely** — drop cash rows at parse time, never stored; all weights recompute without cash
- **(c) Dry powder only** — cash NOT stored as holdings; user types "how much of my cash am I willing to invest"; stored as `dryPowder: number` in `StoredPortfolio` (separate from `holdings[]`)
- Pre-select the user's last choice as default for future imports with a "Last time: option X" hint
- `dryPowder` flows into `buildPrompt()` as available-capital context (part 3 of the prompt); never enters market-value or concentration math
- UI: shown in `ImportModal` between the Select and Confirm steps; only triggered when cash positions are detected in the parsed result

### Step 5 — "Chat with Claude" button + investment profile ✅

#### 5a — User investment profile (storage + guided intake UI) ✅
- `src/types/index.ts` — `ProfileAnswers` + `UserProfile` types
- `src/storage/profileStorage.ts` — `loadProfile()` / `saveProfile()` to localStorage (`pg:me:profile`)
- `src/hooks/useProfile.ts` — hook with `updateGlobal` / `updateAccount` mutations

#### 5b — buildPrompt() pure function ✅
- `src/engine/prompt.ts` — `buildPrompt(snapshot, profile, question, accounts): string`
  - 6-part output: Rules → Snapshot → Dry powder (optional) → Profile → Watchlists (optional) → Question
  - Pure function; profile section omitted if completely empty

#### 5c + 5d — ChatModal + delivery ✅
- `src/components/chat/ChatModal.tsx` — 4 preset intent chips + custom field; global + per-account profile sections (inline editable, auto-saved on blur); collapsible full-prompt preview; "Copy & Open Claude →" button (clipboard + opens claude.ai; label confirms for 3 s)
- "Chat with Claude →" teal pill button added to DashboardHeader (top right)
- Privacy note inline in modal footer

### Step 6 — Quote API ✅
- `src/services/finnhub.ts` — parallel-fetches all non-cash tickers from Finnhub free tier (60 req/min; ~20 tickers well within limit); returns `{ quotes, failed }`
- `src/storage/apiKeyStorage.ts` — stores Finnhub API key in `pg:me:finnhub-key` (browser-only, never leaves device)
- `src/components/quotes/ApiKeyModal.tsx` — one-time key entry modal with show/hide toggle and link to finnhub.io/dashboard
- `DashboardHeader`: "↻ Refresh" button (spins while loading); "Add quotes key" prompt when no key set; "Quotes as of [time]" status line; amber "stale" badge when data is from a previous day
- `usePortfolio`: `refreshQuotes()`, `quotesLoading`, `quotesError`, `quotesAsOf`, `finnhubKey`, `setFinnhubKey` exposed
- Bug fix in `calc.ts`: `allQuoted` check now correctly excludes cash tickers (SPAXX, CASH, etc.) — previously cash positions with no quotes would block Today P&L from ever populating

### Step 4d — "Add account" button flow ✅
- Sidebar "+ Add account" → opens the same `ImportModal` (wired via `onAddAccount` prop)
- `existingAccounts` prop passed from App ensures "will update" badges + overwrite confirmation work correctly for same-name accounts
- See §4.2.3

### Step 4f — Manual account + holdings entry ✅

Full manual-entry flow for non-CSV accounts. See §4.2.6.

**Entry points:**
- Enable disabled "Add manually" button in `EmptyState` → opens `ManualEntryModal`
- "Enter manually instead →" link in `ImportModal` UploadStep → same modal

**New component:** `src/components/import/ManualEntryModal.tsx`
- Step 1: account name (text input; overwrite confirm if name already exists)
- Step 2: quick-add row `[ticker] [shares] [avg cost] [type dropdown] [+ Add]`; running list of pending holdings with × delete; Confirm button

**Holdings table delete:**
- Add `onDeletePosition?: (ticker, account | null) => void` prop to `HoldingsTable`
- × icon appears on row hover; click → inline confirm (names affected account(s))
- New `deleteHoldingsByTicker(ticker, account)` in `usePortfolio` — `account = null` removes from all accounts
- In per-account view: deletes only from that account; in All Accounts view: deletes from all

**Implementation notes:**
- `lastPrice` defaults to `costBasis` for manually-entered holdings (approximation until ↻ Refresh)
- Confirm calls existing `replaceAccount(name, holdings)` — no new storage primitive needed
- `assetType` defaults to `'stock'`; user selects via dropdown (Stock / ETF / Cash)

### Step 4e — Manual position update ✅

Lightweight "record a trade" flow for incremental changes without re-uploading the full CSV. See §4.2.5.

**Entry points:**
- Pencil icon on each holdings table row (appears on hover) → form pre-filled for that position
- `＋ Quick entry` button in the Holdings section header → blank form for any ticker in any account

**Form — two modes:**
- **Add / Remove shares**: enter `Δshares` (positive = buy, negative = sell) + price → app computes new weighted-average cost basis: `new_avg = (old_shares × old_avg + Δshares × price) / new_total_shares`
- **Direct edit**: set total shares / avg cost basis / last price directly (for corrections)

**Implementation notes:**
- New component `src/components/holdings/PositionEditModal.tsx`
- Two mutation paths in `usePortfolio`: `updateHolding(id, patch)` already exists; add `addSharesToHolding(id, deltaShares, pricePerShare)` that computes and applies the weighted avg formula
- If Δshares would make total shares ≤ 0: confirm-to-delete dialog (same pattern as clear-account)
- New ticker (not in current account) → creates a new `Holding` with `assetType` inferred from ticker suffix
- All metrics recompute via existing `buildSnapshot` — no extra wiring needed

### Step 7 — Watchlists: 5-bucket decision board ✅

Redesigned from original spec. Five drag-and-drop buckets for organizing tickers into decision categories.

| Bucket | Who can be in it | Color accent |
|---|---|---|
| **Add Watch** | New tickers NOT in portfolio | Blue |
| **Add** | Existing holdings — want to buy more | Green |
| **Dip-Buy** | Existing holdings — buy more on a dip | Teal |
| **Hold** | Existing holdings — holding steady | Neutral |
| **Exit Watch** | Existing holdings — considering selling | Amber |

**Constraint:** Add Watch accepts only new tickers; the other four accept only existing holdings. Drag-and-drop enforces this.

#### 7a — Data model
- `src/types/index.ts`: add `WatchItem { id, ticker, note?, addedAt }` (Add Watch entries); add `HoldingBucket = 'add' | 'dip-buy' | 'hold' | 'exit-watch'` type
- `src/storage/watchlistStorage.ts`: `loadWatchItems()` / `saveWatchItems()` (key `pg:me:watchlist`); `loadBuckets()` / `saveBuckets()` (key `pg:me:buckets`, stores `Record<ticker, HoldingBucket>`)
- Bucket assignment is stored per-ticker (not per-holding) — a ticker in both Roth and Taxable shares one bucket

#### 7b — TO DECIDE zone UI
- `src/components/watchlist/WatchlistZone.tsx`: 5-column kanban board rendered between Holdings and Analytics; hidden when all buckets are empty
- Each column: header with count badge, drop zone, list of ticker cards
- Cards: ticker + optional note, × to remove; color-coded per bucket
- Add Watch column only: inline `[+ ticker]` input for adding new tickers; rejects tickers already in portfolio
- Drag-and-drop via HTML5 native API; invalid drops (e.g. Add Watch card → Hold) are silently rejected with visual feedback

#### 7c — Prompt packaging + intent buttons
- `src/engine/prompt.ts`: add optional watchlist section to `buildPrompt()` — omitted when all buckets empty; groups by bucket; exit-watch entries include pre-computed gain/loss from snapshot
- `src/components/chat/ChatModal.tsx`: two new intent chips — "What should I add?" (uses Add Watch + Add + Dip-Buy) and "What should I exit?" (uses Exit Watch); chips disabled when respective lists are empty

### Step 8 — Drawdown & Don't-Chase Signals ✅

Local-high-based signals engine. Default state is **quiet** — "No signals — execute the plan."

**Core concept:** "local high" = max split-adjusted close over a rolling 126-day window (≈6 months), excluding the last 3 days so a fresh spike can't become its own baseline. Not the 52-week high — this is what makes it unique vs. other tools.

**Data pipeline:**
- `api/history.ts` — Vercel serverless proxy for Yahoo Finance `/v8/finance/chart/{ticker}`; returns `adjclose` (split+dividend-adjusted); 1-hour CDN cache
- `src/services/finnhub.ts` — `fetch52WeekHigh()` + `fetchNextEarningsDate()` added
- `src/engine/signals.ts` — pure signal engine: `computeReferenceHigh()` (rolling window + spike guard), `isCashFlowEligible()`, `computeSignal()`
- `src/storage/signalStorage.ts` — localStorage cache for price history, signals, config, thesis, earnings

**Signal types:**
- **Don't-chase**: `near_high` (within 5% of local high) or `high_into_earnings` (within 5% AND earnings ≤14 days)
- **Dip-buy eligible**: all 5 gates must pass — at trigger drawdown tier + bucket = dip-buy + cash-flow-eligible asset + thesis intact + reference not inflated

**Config (all thresholds editable):**
- `src/types/index.ts` — `DrawdownTier`, `SignalConfig`, `DEFAULT_SIGNAL_CONFIG`, `PositionSignal`, `PricePoint`, `ReferenceQuality`, `ChaseSignal`
- `src/components/signals/SignalConfigPanel.tsx` — editable drawdown tiers (label/threshold%/color), don't-chase params, reference-high params; Apply/Reset

**UI:**
- `src/hooks/useSignals.ts` — React hook; `refresh()` fetches network data, `recompute()` local-only recompute on config/thesis change
- `src/components/signals/SignalsPanel.tsx` — status bar ("No signals — execute the plan." when quiet), don't-buy group, dip-buy eligible group, DrawdownTable, collapsible config
- `src/components/signals/DrawdownTable.tsx` — per-position table sorted by drawdown; "Local high ⓘ" hover tooltip explains the definition; expandable rows show 5-gate eligibility + asset type selector + earnings info; thesis toggle + bucket selector inline
- `src/App.tsx` — SignalsPanel wired between Decision board and Analytics

**Spike guard:** if local high was >1.4× its 50-day SMA at that point → `referenceInflated = true` → signals discounted (⚡ badge)

**Fallback:** if history is sparse (<10 bars), falls back to Finnhub 52-week high with `referenceQuality: 'fallback'` (~badge)

### Step 9 — Earnings & analyst consensus ✅

New **Earnings** tab (sidebar: Portfolio · Earnings · Analytics) for individual stocks held (ETFs, funds, cash skipped).

**Data (Finnhub free tier, same key as quotes):**
- `/calendar/earnings` → next report date, before open / after close, consensus EPS + revenue for the upcoming quarter, and the just-reported quarter's actuals
- `/stock/earnings` → last 4 quarters EPS actual vs estimate (free-tier limit)
- `/stock/recommendation` → monthly analyst counts (strong buy → strong sell)
- Price targets and multi-quarter forward estimates are paid on Finnhub — deliberately skipped (decision 2026-12-09)

**Code:**
- `src/types/index.ts` — `EarningsEvent`, `EpsQuarter`, `AnalystTrend`, `TickerEarnings`
- `src/engine/earnings.ts` — pure parsers, surprise % (computed in code, Finnhub's own value ignored), 1–5 consensus score, beat record, staleness rules, formatters; `earnings.test.ts`
- `src/services/earnings.ts` + `rateLimiter.ts` — Finnhub calls through a sliding-window limiter (≤45 calls/min, leaves room for quotes), one retry on 429
- `src/storage/earningsStorage.ts` — `pg:me:earnings-v2`; calendar stale after 20h, EPS history + ratings after 7 days or the day after a report
- `src/hooks/useEarnings.ts` — manual Refresh (Shift-click forces full re-fetch), one ticker at a time with progress
- `src/components/earnings/` — `EarningsPanel` (sorted by next date, ≤14d highlighted, bucket tags), `EpsHistoryChart` (Recharts, beat green / miss red), `AnalystMix` (this month vs 3 months ago)
- Holdings table: "E 6d" badge when a stock reports within the signals earnings window
- Signals: `useSignals` reads the next date from the earnings cache first, avoiding a duplicate calendar call
- Chat with Claude: new "EARNINGS & ANALYST CONSENSUS" prompt section (`buildEarningsSection`), all numbers pre-computed

### Step 10 — Encrypted backup and cloud sync ✅ (code; Firebase project not yet created)

Data no longer lives only in one browser. Two layers, both end-to-end encrypted in the browser:

- **Encrypted backup file** (`.pgvault`): download / restore from the "Backup" pill in the header (also on the empty screen). Works with no account.
- **Cloud vault (optional)**: sign in with Google → choose a vault passphrase → a recovery key is shown once → data is encrypted and stored as one Firestore document `vaults/{uid}`. Auto-saves every 3 s while unlocked. Hidden until Firebase env vars are set.

**Privacy model:** the passphrase never leaves the browser. Firestore (and the site owner) only ever sees ciphertext, the user's email, save times and blob size. Security rules additionally stop users from reading each other's ciphertext.

**Code:**
- `src/crypto/vault.ts` — WebCrypto only. Random AES-256-GCM data key; wrapped by PBKDF2-SHA256 (600k) passphrase key and by an HKDF recovery-key key; AAD per purpose; fresh IV per save; change passphrase = re-wrap. `vault.test.ts`
- `src/storage/vaultBundle.ts` — which `pg:me:*` keys are kept (portfolio, profile, watchlist, buckets, thesis, signal config, username, Finnhub key); caches excluded and cleared on restore. `vaultBundle.test.ts`
- `src/services/cloudVault.ts` — lazy-loaded Firebase (auth + Firestore Lite); `saveVault` uses a transaction on `rev` to detect edits from another device. `cloudVault.emulator.test.ts` (`npm run test:rules`, needs Java)
- `firestore.rules` — owner-only get/create/update/delete on `vaults/{uid}`, field whitelist, size cap, rev must increase by 1; everything else denied
- `src/vault/` — `useVault` controller (signed-out → setup / locked → choose → synced, conflict), `VaultRoot` (remounts `<App>` after a restore so hooks re-read storage), `VaultModal` + `VaultButton`
- `vercel.json` — security headers (nosniff, no-referrer, frame DENY)

**Verified:** unit tests; rules + service against the Firebase emulator (owner OK, other user / signed-out denied, stale rev rejected); two-browser end-to-end run in headless Chrome against the emulators (set up → edit autosaves → second browser unlocks with recovery key and sets new passphrase → holdings + Finnhub key appear → backup file restores in a third browser → first browser detects the change and pauses). Google popup itself not testable offline; the test signs in through the auth emulator.

**Not done yet:** per-user localStorage namespace (`pg:<uid>:*`), "remember unlock on this device", Content-Security-Policy, email-link sign-in.

---

## Milestone 3 — Deferred (not now)

| Feature | Why deferred |
|---|---|
| ETF look-through (VTI/VXUS/BND sector weights) | Phase 2; static quarterly JSON update needed |
| Monte Carlo simulation | Phase 2; complex UX/math |
| Built-in LLM chat | Optional upgrade; export+paste covers the need for free |
| Brokerage auto-sync (SnapTrade/Plaid) | Adds OAuth trust chain, costs; CSV import is sufficient for now |

---

## Decisions log

| Date | Decision | Reason |
|---|---|---|
| 2026-06-02 | Light mode as MVP default | User prefers warm paper aesthetic over dark terminal; easier to read in daily use |
| 2026-06-02 | Holdings + Analytics in separate stacked sections | Makes room to add more charts/simulations below without crowding the table |
| 2026-06-02 | Fidelity CSV importer is Step 4 priority | Real portfolio has many lots; manual entry is not viable; this is what makes the tool actually usable |
| Initial | No real-time quotes in MVP | Free tier quote APIs have per-minute call caps; cached quotes + manual refresh is sufficient |
| Initial | All numbers computed in code, never by LLM | LLMs fabricate prices; calc engine is pure testable JS |
| Initial | localStorage only, no backend | Single-user, zero cost, zero infra |
| 2026-06-02 | `claude.ai/new?q=` URL param removed ~Oct 2025 — do not use | Researched by user; clipboard + open tab is the only reliable browser delivery path |
| 2026-06-02 | No two-way sync between app and Claude memory/Projects | App is single source of truth; re-sending the full profile in every prompt guarantees freshness with zero drift |
| 2026-06-02 | "Chat with Claude" is primary feature, not fallback | Clipboard+open is reliable and free; built-in API chat still deferred; profile system makes it meaningfully better than generic paste |
| 2026-06-02 | Guided intake (4 questions) instead of free-text profile box | Open-ended box causes users to miss what matters; structured questions produce consistently useful context |
| 2026-06-02 | Dry powder (option c) is prompt context, never a holding | "Cash willing to invest" is fundamentally different from an invested position; mixing it into market-value math would distort weights and concentration — it's advice input, not a position |
| 2026-06-02 | Buy candidates must never visually blend with real holdings | P2 error-prevention: a user glancing at the dashboard must never mistake a candidate for something they own; dashed border + blue encoding is the hard guarantee |
| 2026-06-02 | Considering-sell is a flag on Holding, not a separate list | Single source of truth — the holding and the exit-watch view are two projections of the same record; a separate list would drift out of sync |
| 2026-12-09 | Optional encrypted cloud sync on Firebase Spark, plus encrypted backup files | Data was lost-able (one browser); end-to-end encryption means the site owner, Google, or a breach only see ciphertext; Firebase free tier never pauses (Supabase pauses after 1 week idle) |
