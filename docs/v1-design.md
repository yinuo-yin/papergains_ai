# Personal Investment Assistant · Design Doc (v1)

> **Historical.** The original v1 design spec, kept for reference. Current direction lives in [product.md](product.md).

> A lightweight, good-looking, single-user (you) tool for daily portfolio insight.
> The core value is: **enter your real holdings once, then auto-compute market value / weights / sector concentration and visualize them** — so you can see at a glance whether you're over-concentrated.
> **AI Q&A is an optional upgrade.** The default is "export a snapshot → paste it into any LLM" (zero cost, uses your existing subscription). If you ever want it built in, you can wire up any LLM's API. **The LLM provider is freely swappable; the architecture is not locked to any single vendor.**

---

## 0. Three Design Goals (the tie-breakers for every decision)

| Priority | Goal | Hard constraint on the design |
|---|---|---|
| **P1** | Minimal cost (ideally free) | Use free-tier data sources; fall back to a "manually-updated quarterly static table" for ETF holdings; deploy on free serverless |
| **P2** | Simple, durable, low-error | Restrained feature set; **all numbers computed in code, never by the LLM**; dead-simple data entry; graceful degradation on failure |
| **P3** | Beautiful, not dated, with personality | One clear aesthetic direction executed with restraint; monospaced figures; dark-first, with texture |

One-line principle: **Boring data layer, opinionated UI.**

---

## 1. Scope

### 1.1 MVP — must have (all at zero API cost)
1. **Fidelity CSV import** — drag in Fidelity's native positions CSV and auto-populate holdings (ticker, shares, cost basis, current value), tagged to an account. **This is a core MVP feature, not a convenience** — with many positions bought at different times/prices, manual entry is impractical; the CSV carries the aggregated cost basis so you never re-key lots. (Phase 1 targets **Fidelity only**.)
2. **Holdings entry / edit** — manual add/edit as the fallback and for tweaks (ticker, shares, cost, account).
3. **Portfolio overview** — total value, today's P/L, total P/L, per-position weights.
4. **Concentration analysis** — sector pie / bar chart that explicitly flags "over-concentrated." **This is the feature you care about most.**
5. **Export snapshot** — one click copies a "structured portfolio snapshot + a preset question" to the clipboard, to paste into any LLM (Claude app / ChatGPT / other). **This is the default AI Q&A path, and it's free.**

### 1.2 Phase 2 (as needed)
6. **Simple simulation** — project a "likely N-year range" from historical returns / volatility (Monte Carlo or simplified).
7. **ETF look-through** — fold the sector weights inside VTI/VXUS/BND into the total portfolio (so concentration is actually accurate).
8. **More brokers** — generalize the importer beyond Fidelity (see §3.5); deferred to keep the Phase-1 parser simple and robust.

### 1.3 Optional upgrade (only if you want a built-in chat)
9. **Built-in LLM chat** — upgrade the export step from "manual paste" to in-app Q&A, which requires wiring up some LLM's API (**any provider**, pay-as-you-go). Build it as pluggable; see §7.

### 1.4 Explicitly NOT doing (prevents bloat, protects P2)
- ❌ Real-time tick-by-tick quotes (a personal portfolio tool doesn't need them; delayed is fine)
- ❌ Order placement / brokerage execution (analysis only, never touch money — also avoids huge compliance & risk)
- ❌ Social features. (Login exists only for optional encrypted sync, §6.1; each user's data is private and end-to-end encrypted.)
- ❌ Complex backtesting engines, option greeks, etc.

---

## 2. Architecture

### 2.1 The one principle you must not compromise ⚠️
> **Numbers are computed by code; only language and reasoning go to the LLM.**

LLMs will confidently fabricate prices and miscalculate percentages. So:

```
Quote API → [your JS] computes hard numbers (value / weights / sector concentration / P&L)
                         │
                         ▼
            feed the ALREADY-COMPUTED numbers to the LLM as context
                         │
                         ▼
            the LLM only: interprets + advises in your style
```

**Never let the LLM do arithmetic or return a "price."** Any number in its output must be quoted from the context you gave it, not computed by it.

### 2.2 Component topology

```
┌─────────────────────────────────────────────┐
│  Browser (React SPA)                          │
│  ┌──────────┐  ┌───────────┐  ┌────────────┐ │
│  │ holdings │→ │ calc engine│→ │ charts /   │ │
│  │ (localDB)│  │ (pure JS,  │  │ overview   │ │
│  │          │  │  testable) │  │            │ │
│  └──────────┘  └─────┬─────┘  └────────────┘ │
│                      │                         │
│             structured snapshot (JSON)         │
│                      │                         │
│         ┌────────────┴────────────┐            │
│         ▼                         ▼            │
│  ┌─────────────┐         ┌────────────────┐    │
│  │ export/copy │         │ built-in chat  │    │
│  │ = DEFAULT,  │         │ = OPTIONAL      │    │
│  │   free      │         │   upgrade       │    │
│  └──────┬──────┘         └───────┬────────┘    │
└─────────┼────────────────────────┼─────────────┘
          │ paste into any LLM      │ fetch(snapshot+question)
          ▼                         ▼
   Claude app / ChatGPT      ┌──────────────────┐
   / any chat product        │ serverless proxy  │ ← API key lives here
   (uses your subscription)  │ (vendor-swappable)│
                            └────┬────────┬─────┘
                                 │        │
                          some LLM's API  quote / holdings API
```

> Note: **the left path (export + paste) is the MVP default and fully free**; the right path (built-in chat + proxy) is an optional upgrade, and the proxy can target whichever LLM provider you like. **The quote API is fully decoupled from the LLM** — even if you never add an LLM, quotes/compute/charts still work.

### 2.3 Why a "tiny backend" is only needed when you wire up an API (optional)
A small backend is needed **only if you choose the "built-in chat" upgrade**. Reason: calling any LLM's API directly from the browser **exposes your API key** (anyone can grab it from DevTools → they burn your money). Fix: a **tiny serverless function** as a proxy, with the key in its environment variables — one file, a few dozen lines, and **the provider is swappable** (just change a base URL and key).
If you stick with the MVP "export + paste" path, **you need no backend at all — a pure static frontend is enough.**

---

## 3. Data Strategy (P1: minimize cost)

### 3.1 A cost reality-check first ⚠️
**Almost every LLM's "consumer subscription" and "API" are billed separately** (Claude, ChatGPT, etc. all work this way) — a subscription buys you the right to use the chat product and **does not include a programmable interface for your own app**; programmatic access requires the **API**, billed per token. So there are two paths:
- **Default (MVP): "export snapshot → paste into the chat product you already subscribe to."** This path costs **zero API dollars** and rides your existing subscription.
- **Upgrade (optional): wire up some LLM's API** for built-in chat. Personal usage is tiny — usually cents per day. You choose the vendor, **a cheaper provider / smaller model lowers cost further**, and you set a spend cap in the proxy to prevent surprises.

> Recommendation: start on the free "export + paste" path. When you genuinely get tired of pasting, comparison-shop the various APIs at that time and wire up whichever has the best price/quality.

> 🚨 **CRITICAL — don't accidentally double-bill yourself (Claude Code / dev environment):**
> Claude Code is **included in Pro/Max subscriptions** and draws from your subscription's shared usage — **unless an `ANTHROPIC_API_KEY` environment variable is set on your machine.** If that variable is present, Claude Code silently authenticates with the API key and bills you at **pay-per-token API rates instead of using your subscription**, so you end up paying for the subscription *and* the API.
> **Before developing this project, run `echo $ANTHROPIC_API_KEY` in your terminal.** If anything prints, `unset` it (or remove it from your shell profile) so Claude Code uses your subscription.
> Note this is a *separate concern* from the app's own LLM calls: if/when you build the built-in-chat upgrade (§7), that proxy *should* use an API key — but that's a deliberate, capped, app-level key, not your shell's global one. Keep the two contexts distinct.

### 3.2 Three data types + free options

| Data type | Purpose | Free option (recommended) | Notes |
|---|---|---|---|
| **Stock quotes** | value / P&L | Finnhub / Twelve Data free tier | Delayed quotes are fine; mind the per-minute call cap → batch + cache |
| **Per-stock sector** | concentration chart | API profile endpoint, **or maintain a static map yourself** | You only hold ~20 tickers; a static map is the most stable, zero-call option |
| **ETF sector weights** | look-through (VTI/VXUS/BND) | **A manually-maintained static JSON, updated quarterly** | This is the key trick for the free approach ↓ |
| **Historical prices** | simulation | Stooq free CSV / Twelve Data | Phase 2 only |

### 3.3 Key trick: a static table for ETF holdings
Real-time ETF holdings data is often paid, but you **hold only a handful of ETFs**, and their sector weights **change slowly**. So:
- Manually copy the sector weights of VTI/VXUS/BND from the issuer sites (Vanguard / Invesco / Schwab) into an `etf-sectors.json`.
- Update it in ~5 minutes once a quarter.
- **Zero API cost, and it makes your concentration analysis actually accurate** (otherwise you'd badly understate your tech exposure).

### 3.4 Call & cache discipline (saves quota + prevents errors)
- **Batch** quote requests (fetch all holdings at once), don't fire one request per ticker.
- Cache results (e.g. localStorage + timestamp); don't re-fetch within the same day.
- Add a manual "Refresh" button; no auto-polling by default.
- **Any API failure must degrade gracefully**: show the last cached value + a "data may be stale" badge, rather than crashing the page.

### 3.5 Importing holdings from brokerages (research: Fidelity / Robinhood)
How easy is it to get your real positions into a code-readable form? It varies a lot by broker. Summary as of 2026:

| Broker | Native export of current positions | Format | Notes for this app |
|---|---|---|---|
| **Fidelity** | ✅ Yes, clean | **CSV** (Excel via Active Trader Pro) | Positions page → Download icon. Includes ticker, quantity, cost basis, current value, gain/loss. **One account per file** (export each separately). CSV has footer/disclaimer rows to skip. **Best-case import path.** |
| **Robinhood** | ⚠️ Weak | PDF statements; transaction-history CSV | No clean one-click "current positions → CSV." Holdings live in monthly/annual **PDF statements**; the CSV export is trade history, not a tidy holdings snapshot. Workarounds: parse the PDF, third-party tools, or an aggregation API. |
| Schwab / Vanguard / E*TRADE / IBKR | ✅ Mostly | CSV / OFX / Flex Query | All offer position downloads; useful if you ever add accounts there. |

**Two strategies, matching the project's cost/simplicity goals:**

1. **Phase 1 — Fidelity CSV import (core feature, free).** Build a dedicated, robust **Fidelity** positions-CSV importer (the cleanest export available), with the generic paste box as a manual fallback. Per-account import, tagged to the account you load. Zero cost, no OAuth, no third-party trust. **Scoped to Fidelity only on purpose** — one known schema means a precise, reliable parser instead of fragile guessing. Full parsing spec in §4.2.1. This is essential for a real, large, multi-lot portfolio where manual entry isn't viable.

2. **Future — aggregation API (auto-sync, optional).** Services like **SnapTrade** (and Plaid Investments) expose a single unified API that connects to Robinhood, Fidelity, Schwab, etc. and returns **structured holdings/balances/transactions** — eliminating manual CSV and keeping data fresh automatically. This is the "ideal code-readable form" you asked about. Trade-offs: requires OAuth-style account linking, adds a third party into your credentials' trust path, and has cost/limits beyond small free dev tiers. **Good as a later upgrade, not MVP** (it conflicts with the "minimal cost + minimal moving parts" goals early on). Listed in the roadmap (§11).

> Practical takeaway: for Fidelity, native CSV import is great. For Robinhood, expect to paste/hand-enter (or parse a PDF) until you decide an aggregation API is worth the added complexity.

---

## 4. Features & Interface Structure (P2: simple & durable)

### 4.1 Information architecture — account sidebar + a consolidated view
Although there is one user, that user has **several accounts** (Taxable, Roth, …). So the layout has a **left sidebar to switch accounts**, plus an **"All Accounts" consolidated view** that merges every holding across accounts into one picture. Daily use is "open → glance → ask one thing," so the main area stays a **single-screen dashboard**:

```
┌───────────┬──────────────────────────────────────────────┐
│ ACCOUNTS  │  Overview: total value · today P&L · return on invested │
│           ├──────────────────────────────────────────────┤
│ ▸ All     │  Concentration chart (hero — sector weights,  │
│   (合并)  │  cash/invest toggle, concentration flags)      │
│ ▸ Taxable ├──────────────────────────────────────────────┤
│ ▸ Roth    │  HOLDINGS — real positions                    │
│ ▸ …       │  (each row flaggable "considering sell")       │
│           ├──────────────────────────────────────────────┤
│ + Add acct│  ── TO DECIDE ──────────────────────────────  │
│           │  Buy candidates  │  Considering-sell view     │
│           ├──────────────────────────────────────────────┤
│           │  Chat with Claude (sticky) + intent buttons   │
└───────────┴──────────────────────────────────────────────┘
```

- **Sidebar (left)**: lists each account + an **"All Accounts"** item pinned at top (the default landing view). Selecting an account filters the whole dashboard to that account; selecting "All Accounts" shows the consolidated picture.
- **"All Accounts" consolidated view (the key one)**: every holding across all accounts, merged. **The same ticker held in multiple accounts is aggregated into one line** (e.g. AAPL in both Roth and Taxable → one AAPL row with combined shares/value), with a small breakdown showing the per-account split. This is where true total concentration and asset allocation live.
- **Per-account view**: the same dashboard scoped to one account — useful for account-specific decisions (e.g. "what's my Roth mix?", tax-lot thinking in Taxable).
- Each header (total value / P&L) recomputes for the current scope (selected account vs. all).
- **TO DECIDE zone**: below holdings, above the Chat action area. Contains buy candidates and the considering-sell view. No tabs — everything visible at a glance. See §4.5.
- **"+ Add account" button** (sidebar, bottom): opens the same import/entry modal scoped to a new account name — user picks "Upload CSV" or "Enter manually." Identical flow to first import; the new account appears in the sidebar immediately on confirm. See §4.2.3 for detail.

> Design note: keep "All Accounts" the default. The whole point of this tool — seeing that you're 58% tech *across everything* — only emerges at the consolidated level; per-account views alone hide it.

### 4.2 Holdings entry — Fidelity CSV import is the primary path
> With many positions across multiple lots/prices, **manual entry is impractical** — so the CSV importer is the main way in, and manual entry is the fallback for edits and one-offs.

**Primary: Fidelity positions CSV import**
- Flow: **pick the target account → drop its CSV → preview parsed rows → confirm**. Fidelity exports **one account per file**, so you import each account separately; the "All Accounts" view stitches them together.
- The CSV already contains **aggregated cost basis and current value per position**, so multi-lot complexity is handled for you — **no need to enter individual purchase lots or dates.**
- See §4.2.1 for the exact column mapping.

**Fallback: manual entry**
- **Paste-to-enter**: a text box where you paste lines like `AAPL, 10, 150, Roth` (comma/tab-delimited), parsed into multiple holdings at once.
- **Inline editing**: edit numbers directly in the table; save on blur.
- **Per-holding fields**: ticker, shares, cost basis (optional), account.
- **Forgiving input**: auto-uppercase and trim tickers; flag invalid input inline without blocking; require confirmation to delete.

#### 4.2.1 Fidelity CSV — parsing spec (Phase 1 targets Fidelity only)
Fidelity's "Portfolio_Positions_*.csv" is a known, stable schema, so the parser can target it precisely rather than guessing. Map these columns → `Holding` / display:

| Fidelity column | Maps to | Notes |
|---|---|---|
| `Symbol` | `ticker` | Skip non-equity rows like `Pending Activity`; cash shows as `SPAXX**`/`FCASH**` → map to a "Cash" pseudo-position |
| `Description` | display name | |
| `Quantity` | `shares` | |
| `Last Price` | live-ish price (from file) | App can still refresh via quote API later |
| `Current Value` | `value` | Use directly; don't recompute from price×qty (avoids rounding drift) |
| `Average Cost Basis` | `costBasis` (per share) | This is the multi-lot blended cost — exactly what you want |
| `Cost Basis Total` | total cost | For total P&L |
| `Total Gain/Loss Dollar` / `%` | total P&L (sanity check) | Optional; cross-check your computed value |
| `Account Number` / `Account Name` | `account` | A single file may contain one account; still read it rather than assume |
| `Type` | `assetType` hint | |

**Robustness rules (must-haves):**
- **Skip junk rows**: the file ends with **disclaimer/footer text lines** and may include blank lines, summary rows, and a `Pending Activity` row — the parser must ignore anything that isn't a real position row (e.g. require a valid `Symbol` + numeric `Quantity`).
- **Strip formatting**: values arrive as strings like `"$1,234.56"`, `"+12.34%"`, `"n/a"` — sanitize (`$`, `,`, `%`, whitespace) before `parseFloat`; treat `n/a`/empty as null.
- **Handle cash**: money-market/core positions (`SPAXX`, `FCASH`) should map to a "Cash" line so totals/weights are correct (an account can be mostly cash, so this matters).
- **Preview before commit**: show a parsed table with a count ("Parsed 23 positions, skipped 4 non-position rows") and let the user confirm or cancel — prevents silently importing garbage.
- **Re-import = replace, not duplicate**: importing the same account again should **replace** that account's holdings (match on account), not append duplicates. Ask before overwriting.
- **Encoding**: read as UTF-8; don't open/resave the CSV in Excel first (it can reformat and break parsing — note this in the UI hint).

> Implementation tip: use **PapaParse** for CSV; keep the Fidelity-specific column mapping in one isolated module (`parsers/fidelity.ts`) behind a generic `ImportSource` interface, so adding another broker later (Phase 2) is just a new parser, not a rewrite.

#### 4.2.0 Broker quick-links — onboarding aid on both entry points

Both the **empty state** (new user) and the **"↻ Update CSV"** flow (existing user) should surface a small set of direct links to common brokerage download pages. This removes the friction of "where do I find the CSV?" — which is the most common first-time stumbling block.

Suggested links (static, hardcoded — no API needed):

| Broker | Link target | Notes |
|---|---|---|
| **Fidelity** | `https://digital.fidelity.com/ftgw/digital/portfolio/positions` | Direct to Positions page; user clicks the download icon |
| **Schwab** | `https://client.schwab.com/app/accounts/positions` | Positions page |
| **Vanguard** | `https://investor.vanguard.com/investor-resources-education/portfolio-holdings` | Holdings overview |
| **Robinhood** | `https://robinhood.com/account/history` | No clean CSV; link to account history as a fallback |

Display as a compact row of small pill links (e.g. "Open Fidelity ↗ · Schwab ↗ · Vanguard ↗") below the drag-and-drop zone in the import modal and on the empty state. Open in a new tab. This is purely navigational — no OAuth, no data exchange with those sites.

#### 4.2.2 Cash handling at first import — three-way choice

At the moment the user confirms a Fidelity CSV import, ask how cash positions (SPAXX, CORE, etc.) should be treated. Three options:

**(a) Import cash as-is** *(default)* — stores cash as holdings with `assetType: 'cash'`. The existing show/hide toggle remains available post-import. Totals and weights include cash.

**(b) Exclude cash entirely** — cash rows are dropped at parse time and never stored. All percentages recompute without cash. Best when the user treats brokerage cash as irrelevant to their investment picture.

**(c) Record dry powder only** — cash rows are NOT imported as holdings. Instead, the user types one number: "of my total cash, how much am I still willing to invest?" This is stored separately as `dryPowder` (not in `Holding[]`) and flows into the Claude prompt as available-capital context — but is **never included in market-value, weight, or concentration calculations.**

**Conceptual boundary (must hold):**
Dry powder is fundamentally different from an invested position. "Cash still willing to invest" is advice context — knowing the user has $X of dry powder is essential for "what should I add?" suggestions (§4.5, §4.4) — but it is not a holding. It must never appear in sector weights, total portfolio value, or concentration flags. This mirrors the rule for buy candidates: presence in the dashboard ≠ inclusion in the math.

**UX details:**
- The three-way choice is made at import time and is permanent for that import. Re-importing resets it.
- Optionally pre-select the user's last choice as the default for future imports, with a note like *"Last time: option (c), $5,000 — change?"* — surface the staleness tradeoff explicitly.
- This import-time decision is **separate** from the post-import show/hide toggle. A user who chose (a) still has the toggle; a user who chose (b) or (c) has no cash in storage to show or hide.

#### 4.2.3 "Add account" button — later step

The **"+ Add account"** button in the sidebar opens the same import / entry modal that the empty state uses, but scoped to adding a new account on top of existing ones. The flow is identical to first import:

1. User clicks "+ Add account" → modal opens.
2. User picks: **Upload CSV** (Fidelity or future brokers) or **Enter manually** (fallback).
3. On CSV upload: same parse → cash-handling choice (§4.2.2) → select/rename account → confirm.
4. The new account appears in the sidebar immediately; existing accounts are unaffected.

**Why it's a later step:** the current "↻ Update CSV" button already covers re-importing an existing account. The add-account path only becomes essential when the user has multiple brokerages they haven't yet imported. Implement after the core import flow is stable.

**Key constraint:** if the user gives the new account the same name as an existing one, treat it as a re-import (show the overwrite confirmation from §4.2.1) rather than silently creating a duplicate.

#### 4.2.5 Manual position update — "I bought more shares"

The CSV importer is the primary path, but re-uploading the full CSV every time you make a small trade is too heavy. This feature lets you record an incremental change directly.

**Entry points:**
- A small pencil / edit icon that appears on hover on each row in the holdings table → opens the update form pre-filled for that position.
- A `＋ Quick entry` button in the Holdings section header → same form, but ticker field is blank (for adding a new position to an existing account without a CSV).

**Two modes in the form:**

| Mode | When to use | What the user enters | What the app does |
|---|---|---|---|
| **Add / Remove shares** | Bought more, or sold some | Quantity (positive = buy, negative = sell) + price per share | Computes new weighted-average cost basis: `new_avg = (old_shares × old_avg + Δshares × price) / new_total_shares` |
| **Direct edit** | Correction, manual override | Any field directly: total shares, avg cost basis, last price | Stores as-is; no formula applied |

**Behaviour rules:**
- **Existing ticker in account**: `Add/Remove` mode updates share count and recalculates avg cost. `Direct edit` overwrites the field touched.
- **New ticker**: treated as a new holding added to the selected account; `Add` mode uses the entered price as both last price and avg cost.
- **Sell all / zero shares**: warn before saving ("This will remove VOO from your holdings — continue?") and delete the holding on confirm rather than leaving a zero-share row.
- **Negative result**: block a remove-shares entry that would make total shares go below zero.
- **All metrics recompute immediately** after save (weights, P&L, sector concentration, concentration flags).
- **No undo** — same pattern as the importer; the user can re-edit or re-import to correct mistakes.

**What this is NOT:** this is not a full trade history / tax-lot ledger. It tracks the *current state* of a position (total shares, blended avg cost), not individual purchase events. The CSV import is the authoritative source of truth; this feature records incremental changes on top of the last import.

#### 4.2.6 Manual account + holdings entry

For users who can't or won't upload a CSV (Robinhood, non-Fidelity brokers, small accounts), a manual entry flow lets them type holdings directly.

**Entry points:**
- EmptyState "Add manually" button (currently disabled placeholder — enable it)
- UploadStep in ImportModal: a small "Enter manually instead →" link below the drop zone
- Both open `ManualEntryModal`

**Two-step flow:**

*Step 1 — Account name*
- Single text input: "Name this account" (e.g. "Robinhood", "WealthSimple")
- If the name matches an existing account → show overwrite confirmation (same pattern as CSV re-import)

*Step 2 — Holdings entry*
- A **quick-add row** at the top: `[TICKER]` `[Shares]` `[Avg cost $]` `[Type ▾]` `[+ Add]`
  - Ticker: required, auto-uppercased
  - Shares: required, > 0
  - Avg cost: optional, per-share
  - Type: dropdown — Stock / ETF / Cash; defaults to Stock
  - Enter key in any field moves focus forward; Enter on last field = Add
- Below: a **running list** of added holdings with a × delete button per row
- A **Confirm** button (disabled until ≥ 1 holding) adds the account to the portfolio
- `lastPrice` defaults to `costBasis` when no price is available — shown as an approximation until the user runs ↻ Refresh

**Deleting holdings from the main table:**
- Each row in HoldingsTable shows a small × icon on hover
- Click × → inline confirm on the row ("Remove AAPL from Taxable? Yes / Cancel")
- In the "All Accounts" consolidated view: confirm names all affected accounts ("Remove AAPL from Taxable + Roth?")
- On confirm, all underlying Holding records for that ticker (in the relevant scope) are removed

#### 4.2.4 Clear data — UI-accessible, no DevTools required

Users need to be able to clear their portfolio data without opening the browser's developer tools. Provide two granularities, both accessible from the UI and both requiring explicit confirmation (§9):

- **Clear one account**: in the sidebar, a right-click / long-press / kebab menu on any account item exposes a "Clear account…" option. Confirmation dialog names the account and the position count ("This will permanently remove 16 positions from Individual - TOD."). Cannot be undone.
- **Clear all data**: in a settings or danger-zone area (e.g. a small "⚙" or "…" menu in the sidebar footer), a "Clear all portfolio data…" option resets everything — holdings, quotes cache, profile, dry powder — to the new-user state. Confirmation dialog is more prominent ("This will remove all your holdings across all accounts and cannot be undone.").

**Implementation note:** both actions call `clearAll()` (or a new `clearAccount(name)` helper) from `portfolioStorage.ts` and reset React state. After clear-all, the app transitions to the empty state. After clear-account, the sidebar updates and "All Accounts" recomputes without that account.

### 4.3 Concentration analysis (the core feature)
- Respects the current scope: in **"All Accounts"** it shows true *total* concentration (the headline use case); in a per-account view it scopes to that account.
- Default by **sector**; toggle to **by account** (how much of the total each account holds) and **by single-position weight**.
- **Proactive alerting**: when a sector exceeds a threshold (e.g. 40%), call it out directly with color/text ("Tech 62% — highly concentrated"), instead of making the user infer it from the chart.
- A **"look through ETFs"** toggle — so you can directly see the "surface vs. true" tech weight difference (that contrast is itself insightful).
- **Buy candidates and sell-watch items are strictly excluded from all concentration math** — they are decision context, not positions. See §4.5.

### 4.4 "Chat with Claude" — context packager (primary AI path, zero API cost)

The app's job is to be a **context packager**: on demand it assembles (1) the holdings snapshot and (2) the user's investment profile into one well-structured prompt and hands it to the user's own Claude session. All numbers are computed in code; Claude only reasons over pre-computed figures and never calculates anything itself. This rides the user's existing Claude subscription — zero marginal cost.

#### Delivery mechanism (researched — important constraints)

> ⚠️ The `claude.ai/new?q=...` URL parameter that previously pre-filled the chat input was **removed around October 2025**. Do not build the browser flow on it.

- **Default (all environments, fully reliable):** `navigator.clipboard.writeText(prompt)` + `window.open('https://claude.ai')`. One click copies the prompt; one click opens the tab. User pastes (Cmd/Ctrl+V) and sends. One extra keystroke — fully robust, zero dependencies.
- **Optional enhancement (desktop):** The Claude Desktop app supports a `claude://` deep link with a `q` parameter that pre-fills the input for review before sending. Detect a desktop environment (e.g. `window.__TAURI__` or a capability check) and offer a true one-click path; fall back to clipboard+open otherwise.

#### User investment profile — guided intake

A blank free-text box is too open-ended; users miss what matters. Instead, a **guided intake** of four short questions produces structured-but-natural answers that are stored verbatim and included in every packaged prompt.

**Two layers:**
- **Global profile** — cross-account investment style and philosophy; rarely changes (e.g. "conservative, small position sizes, no leverage, long-term horizon").
- **Per-account profile** — each account's specific role, goal, and constraints (e.g. "Roth: long-term growth, 10+ year horizon; Taxable: broad index funds, low turnover").

**Intake questions** (four, the fourth optional):
1. *Goal + horizon*: "What is this account for, and when might you need the money?"
2. *Style + risk*: "How would you describe your investing style and risk tolerance?"
3. *Rules + limits*: "Any rules or limits I should always respect? (e.g. no leverage, small positions, tax considerations)"
4. *(Optional, free text)* "Anything else you want Claude to know?"

Answers are stored as **natural-language text** in localStorage (same namespace as holdings). Included verbatim in every prompt — no summarization or inference by the app.

**Architectural rule — single source of truth:**
Do NOT attempt two-way sync between the app and Claude's memory or Projects. The app is the single source of truth for the profile. "Keeping Claude up to date" simply means re-sending the full current profile inside every prompt. This guarantees Claude always has the latest version with zero drift and zero maintenance cost.

#### Preview / confirm — the "use moment = update moment"

Don't bury the profile in a settings page no one revisits. When the user clicks **"Chat with Claude":**
1. Show an editable **preview** of exactly what's about to be sent: profile + holdings snapshot + selected question, with a "last updated on [date]" note.
2. The user can tweak the profile inline in that moment, then click Send / Copy.
3. Any edits are persisted back to localStorage automatically.

This keeps the profile naturally current with no separate upkeep ritual.

#### Preset intent buttons

Instead of a free-text box as the only input, offer intent buttons that append different questions to the same packaged prompt:
- "Find concentration risks"
- "What should I add to this account?"
- "Full portfolio checkup"
- "If tech sells off 20%, what's my exposure?"
- "Are these worth entering now?" ← uses buy-candidates list (§4.5); included only when list is non-empty
- "Is it time to sell these?" ← uses considering-sell list (§4.5); included only when list is non-empty
- + one optional custom question field

#### Packaged prompt structure (4-part)

```
1. Rules preamble (fixed)
   Role + hard constraints: never compute, not financial advice, stay concise.

2. Holdings snapshot (from calc engine)
   PortfolioSnapshot JSON — positions, weights, sector concentration,
   invested vs. cash breakdown, concentration flags. All pre-computed.

3. Available capital / dry powder (optional, from §4.2.2)
   Included only when the user chose option (c) at import time.
   e.g. "Available to invest: $5,000 (not included in the snapshot above)"
   Never part of market-value math — context only.

4. User profile (from localStorage, verbatim)
   Global investment philosophy + per-account goals / constraints.

5. Watchlist context (optional, from §4.5)
   a. Buy candidates: { ticker, note } for each — included only when non-empty.
   b. Considering-sell: { ticker, sellNote } for flagged holdings — included only when non-empty.
   Each section omitted entirely if the corresponding list is empty.

6. Question (from intent button or custom input)
```

`buildPrompt(snapshot, profile, question)` is a **pure function** that produces this text. It is shared by clipboard delivery and any future built-in chat upgrade — so the upgrade path is adding a thin network wrapper around the same output.

#### Privacy notice

Surface a one-line note near the send button: *"This sends your holdings and profile to your own Claude session — nothing is stored by this app beyond your browser."*

#### Optional upgrade — built-in chat (still deferred)

Replacing clipboard + open with in-app send/receive requires a serverless proxy to hold the API key securely (§2.3, §7.3). Still an optional upgrade for later. Because `buildPrompt()` is shared, the upgrade is a thin wrapper — business logic unchanged.

### 4.5 Watchlists — "considering buying" and "considering selling"

Two lightweight decision lists that live below the holdings table (the "TO DECIDE" zone, see §4.1). They are packaged into Claude prompts but **excluded from all market-value, weight, and concentration math** — presence in the dashboard ≠ an investment position.

#### Data model (see also §6)
- **Buy candidates**: stocks not yet owned. `{ id, ticker, note, addedAt }` — `note` is free-text ("why / what I'm waiting for"). Stored as a small array in localStorage alongside holdings.
- **Considering sell**: a flag on existing holdings, not a separate list. Each `Holding` can carry `consideringSell: boolean` and `sellNote: string` ("what's holding me back"). The holdings table and the considering-sell view are two views of the same data — single source of truth, no duplication.

#### Visual encoding — three categories, instantly distinguishable (P3)
| Category | Treatment |
|---|---|
| Holdings (real positions) | Primary / neutral — the baseline |
| Buy candidates | Dashed border, cool blue accent — reads "don't own this yet" at a glance |
| Considering sell | Warm amber tag, shown both inline on the holding row and in the TO DECIDE zone |

**Key rule (P2 — error prevention):** Buy candidates must **never visually blend with real positions.** A user must never glance at the dashboard and mistake a candidate for something they own. The dashed border + blue encoding is the guarantee.

#### Layout — TO DECIDE zone
Positioned below the holdings table, above the Chat action area. No tabs — everything visible at a glance (daily-use tool):

```
─── TO DECIDE ──────────────────────────────────────
 BUY CANDIDATES                  CONSIDERING SELL
 [TSLA] Want more EVs,           [XYZ] Up 80%, want to  
 waiting for pullback     ···     lock gains but afraid of
 [AMD] ...                        missing more upside ···
 [+ Add ticker]                  (auto-pulled from holdings)
────────────────────────────────────────────────────
```

- When either list is **empty**: collapse that sub-zone or show a faint one-line hint ("Nothing yet — flag a holding to sell, or add a ticker you're watching").
- On narrow screens: the two sub-zones stack vertically; prefer cards over inline tables.

#### Interaction — low friction so it gets used daily (P2)
- **Flag for sell**: a small toggle/tag directly on the holding row — no separate flow. Tapping it flags the holding and optionally opens a one-line note field inline.
- **Add a buy candidate**: a lightweight inline input row at the bottom of the buy-candidates zone (ticker + one-line note), quick-entry style. No modal.
- **One-tap Claude**: each watchlist item has a small "Ask Claude →" action that auto-selects the matching intent button and packages only that single item into the prompt.
- **Remove / unflag**: swipe-to-delete on mobile; a small × on desktop.

#### Prompt packaging (see §4.4)
Two optional sections appended to the snapshot — included only when non-empty:
1. Buy candidates: `{ ticker, note }` for each item.
2. Considering-sell: `{ ticker, currentValue, totalGainLossPct, sellNote }` for each flagged holding — numbers pre-computed in code, Claude only interprets.

The two new intent buttons ("Are these worth entering now?" / "Is it time to sell these?") each package only the relevant list, keeping the prompt focused.

---

## 5. Visual Design (P3: good-looking, with attitude)

> Principle: **one clear aesthetic direction, executed with restraint.** A financial data UI's worst failure modes are "flashy but unprofessional" and "template-y AI purple gradients." Below are two fully-formed directions — pick one, don't mix.

### Direction A (recommended): "Quiet Premium Terminal"
Feel: like a precise, restrained, well-made instrument. Dark-first, data is the hero, minimal ornament but every detail considered. Comfortable to stare at daily.

- **Theme**: dark-first (a near-black around `#0E0E10` with a faint warmth, not pure black). Optionally offer a warm paper-like light mode toggle.
- **Color**: large neutral dark fields + **one restrained accent**. Use a calm accent (e.g. deep teal `#2DD4BF` or amber). For gains/losses, **avoid harsh pure red/green** — use softer tones (e.g. `#34D399` / `#F87171`); easier on the eyes long-term and more refined.
- **Type** (avoid Inter/Roboto/system fonts):
  - Data/numbers: a **monospace** is key — aligned figures read as professional. Try `IBM Plex Mono` / `Geist Mono` / `Commit Mono`.
  - Display/headings: a font with character, e.g. `Fraunces` (elegant serif with an editorial feel) or `Geist` (clean, modern).
  - Body: a restrained, readable companion paired with the display face.
- **Details**: hairline borders + subtle inner shadow for "layers"; a faint noise/grain overlay for texture; gentle count-up animation when numbers change; skeleton loaders instead of spinners.

### Direction B: "Editorial Data"
Feel: light, generous whitespace, big headlines — like the interior page of a beautifully-designed finance magazine. Brighter, more relaxed, more "fun."

- **Theme**: warm white / cream background (`#FAF8F3`), deep ink text.
- **Color**: black/white/gray dominant + one vivid accent (e.g. electric blue or vermilion), used sparingly.
- **Type**: a large, impactful serif display face (e.g. `Fraunces` / `Instrument Serif`) + monospace numbers.
- **Layout**: asymmetric grid, bold whitespace, key figures rendered as "big-type poster" focal points.

### 5.1 Rules for both directions
- **Numbers always monospaced and aligned** (right-aligned numeric columns).
- **Don't signal gains/losses by color alone** (accessibility + refinement): pair with ▲/▼ symbols or signs.
- **Use motion at the highlight moment**: one well-orchestrated load-in (staggered fade) beats scattered micro-interactions.
- **Avoid**: purple gradients, template-y card shadows, default Material Design components, emoji clutter.

---

## 6. Data Model (State)

`localStorage` is the working copy (fast, offline, zero cost).

### 6.1 Encrypted backup and sync (added 2026-12-09)

localStorage alone can be wiped (clearing site data, a new browser, Safari's 7-day storage cleanup), so the app adds two optional, end-to-end encrypted layers:

- **Backup file** (`.pgvault`): the kept `pg:me:*` keys, encrypted with a passphrase, downloaded / restored from the header "Backup" pill.
- **Cloud vault**: Google sign-in (Firebase Auth) + one Firestore document per user, `vaults/{uid}`, holding only ciphertext. Free Firebase Spark plan, no card.

Rules that must hold:
- Encryption happens in the browser (WebCrypto AES-256-GCM). The passphrase and keys are never sent anywhere; the site owner cannot read users' data.
- A random data key is wrapped by the passphrase (PBKDF2-SHA256, 600k) and by a one-time recovery key. Lose both → data is gone; this is intended.
- `firestore.rules` allow each user only their own document; everything else is denied.
- Caches that can be re-downloaded are never synced.
- With no Firebase env vars the app behaves exactly as before, plus backup files.

```ts
type Account = 'Taxable' | 'Roth' | string;

interface Holding {
  id: string;
  ticker: string;
  shares: number;
  costBasis?: number;      // optional, for total P&L
  account: Account;
  assetType: 'stock' | 'etf' | 'cash';
  // Watchlist fields (§4.5) — stored on the holding, never affect math
  consideringSell?: boolean;
  sellNote?: string;       // free-text "what's holding me back"
}

// Buy candidates — stocks not yet owned (§4.5)
// EXCLUDED from all value / weight / concentration calculations
interface BuyCandidate {
  id: string;
  ticker: string;
  note: string;            // "why / what I'm waiting for"
  addedAt: number;         // unix timestamp ms
}

interface Quote {           // from the quote API, cached
  ticker: string;
  price: number;
  changePct: number;        // today
  asOf: number;             // timestamp
}

interface PortfolioSnapshot { // produced by the calc engine; also what's fed to the LLM
  totalValue: number;
  dayPnL: number;
  totalPnL: number;
  investedCost: number;      // total cost basis of non-cash positions
  investedPnL: number;       // P&L on invested positions only
  investedPnLPct: number;    // % return on invested capital (ex-cash)
  positions: { ticker: string; value: number; weightPct: number; }[];
  sectorWeights: { sector: string; weightPct: number; }[]; // ETF look-through applied
  concentrationFlags: string[]; // e.g. ["Tech 62% exceeds 40% threshold"]
  accounts: { account: Account; value: number; weightPct: number; }[];
}

// ── Dry powder (§4.2.2, option c) ────────────────────────────────────────────
// Stored separately from Holding[]. NEVER included in market-value or concentration math.
// Flows into the Claude prompt as available-capital context only.
// dryPowder: number | null  (null when option (a) or (b) was chosen at import)

// ── User investment profile (§4.4) ───────────────────────────────────────────
// Stored in localStorage alongside holdings. Included verbatim in every prompt.

interface ProfileAnswers {
  goal: string;        // Q1: time horizon + purpose
  style: string;       // Q2: risk tolerance / investing style
  rules: string;       // Q3: hard constraints (no leverage, etc.)
  other?: string;      // Q4: optional free text
  updatedAt: number;   // unix timestamp ms
}

interface UserProfile {
  global: ProfileAnswers | null;             // cross-account philosophy
  accounts: Record<Account, ProfileAnswers>; // per-account overrides
}
```

---

## 7. LLM Integration (optional upgrade; provider-agnostic)

> Whether via "export + paste" or "built-in chat," **the core is the same prompt**; only the delivery differs. Designing it provider-agnostic lets you later pick whichever LLM has the best value.

### 7.1 Prompt / system essentials (shared by both paths)
- Role: a pragmatic, steady-leaning investing sparring partner; **does not decide for the user, not financial advice.**
- **Hard rule: never compute or fabricate any number; all numbers must be quoted from the snapshot in the message.**
- Style: concise, direct, with rationale; may flag concentration / risk.

### 7.2 Unified request content (4-part structure)

```
1. [Rules preamble — fixed]
   You are my portfolio sparring partner. Rules:
   - Never compute or fabricate any number; use only values from the snapshot below.
   - Pragmatic, steady-leaning; concise and direct with rationale.
   - Not financial advice; you may flag concentration and risk.

2. [Holdings snapshot — from calc engine, JSON]
   { totalValue, dayPnL, investedCost, investedPnLPct,
     positions: [...], sectorWeights: [...], concentrationFlags: [...] }

3. [User profile — from localStorage, verbatim natural language]
   Global: { goal, style, rules, other }
   Per-account: { [accountName]: { goal, rules, other } }

4. [Question — from preset intent button or custom input]
   e.g. "Find my top concentration risks and suggest one rebalancing move."
```

- `buildPrompt(snapshot, profile, question)` is a **pure function** producing this text.
- **Clipboard delivery**: assemble → copy to clipboard → open claude.ai. User pastes and sends.
- **Built-in chat** (future): the same content as the request body to the proxy (§7.3). Zero rewrite needed.
- The profile (part 3) is new vs. the original design; it is what makes the advice personalized rather than generic.

### 7.3 Provider abstraction layer (only needed for built-in chat)
- Define a minimal interface `LLMProvider { send(messages): Promise<string> }`.
- Write a thin adapter per provider (main differences: endpoint, auth header, request/response field names).
- Swapping providers = swap an adapter + change the key/base URL in env vars; **business code unchanged.**
- This makes migrating from provider A today to a cheaper B tomorrow nearly free.

### 7.4 Simulation split (Phase 2)
- **Run the Monte Carlo / range math in JS** (from historical annualized return + volatility + correlation).
- The LLM (if wired) only **puts the simulation results into plain language** ("over 10 years, likely lands in the X–Y range; in a tech-selloff scenario…").
- Same rule: the LLM doesn't compute, it only interprets.

---

## 8. Recommended Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **React + Vite + TypeScript** | familiar to you, mature ecosystem, fast start |
| Styling | Tailwind CSS (+ CSS variables for theming) | fast, controllable, easy to implement either theme above |
| Charts | **Recharts** or **visx** | Recharts is quick to learn; visx is more customizable and better-looking |
| Motion | Motion (Framer Motion) | load-in / number animations |
| Storage | localStorage + optional end-to-end encrypted Firebase vault (§6.1) | zero cost; owner cannot read users' data |
| Proxy (only for built-in chat) | **Cloudflare Workers** or **Vercel Functions** | free tier suffices for single-user; hides the API key; **provider-swappable** |
| Deploy | Cloudflare Pages / Vercel | free, one-click (the MVP is a pure static frontend) |

> Cost structure: **MVP (incl. export + paste) = fully $0** (static + free quote tier + your existing subscription). Only the "built-in chat" upgrade adds a tiny LLM API token cost, and the provider is your choice.

---

## 9. Anti-Error Checklist (P2 in practice)

- [ ] Numbers in LLM output may only come from the snapshot; enforce in the system preamble.
- [ ] The calc engine is pure functions, unit-testable (assert weights/concentration for several holding sets).
- [ ] Quote/network failure → degrade to cached value + stale badge, never a blank screen.
- [ ] Holdings have a single source of truth; charts/snapshot recompute automatically after edits.
- [ ] Deleting/clearing requires confirmation — both clear-account (names the account + position count) and clear-all (more prominent warning); neither is reversible (§4.2.4).
- [ ] The API proxy sets a spend cap + simple rate limit to prevent runaway charges.
- [ ] Ticker input normalized (uppercase, trim, existence check).
- [ ] **Dev environment: confirm no global `ANTHROPIC_API_KEY` is set (`echo $ANTHROPIC_API_KEY`), so Claude Code uses your subscription instead of billing you at API rates.**

---

## 10. Suggested Build Order

1. **Static skeleton + fake data**: stand up the dashboard visuals (account sidebar + "All Accounts" view) first (Direction A or B), using hardcoded holdings to nail layout and aesthetics. ← satisfies P3 first, and is the most rewarding.
2. **Data model + calc engine + localStorage**: `Holding[]` as single source of truth; compute weights and the concentration chart (sectors via static map first, no ETF look-through yet). Manual entry works here.
3. **Fidelity CSV importer**: `parsers/fidelity.ts` behind an `ImportSource` interface — pick account → drop CSV → preview → confirm. ← **this is what makes the tool actually usable for your real (large, multi-lot) portfolio.** Do it early, not late.
4. **"Chat with Claude" button + user investment profile**: guided intake (4 questions) stored in localStorage; preview/confirm before sending; preset intent buttons; `buildPrompt(snapshot, profile, question)` assembles the 4-part prompt; clipboard + open claude.ai is the delivery default (the `claude.ai/new?q=` URL param was removed Oct 2025 — do not use it). ← **at this point, the free version is fully usable and personalized.**
5. **Wire up the quote API**: auto-refresh value/P&L + caching & degradation (CSV gives a starting price; this keeps it current).
6. **ETF look-through + simulation**: make concentration precise; add the forward simulation.
7. **(Optional) built-in LLM chat**: build it only when pasting gets annoying; at that time, compare API prices across vendors and wire up the best value.

---

## 11. Future / Possible Enhancements (roadmap — not now)

Things intentionally deferred. Designing the MVP cleanly (single source of truth for holdings, pure-function calc engine, provider-agnostic prompt) keeps all of these cheap to add later.

| Item | What it adds | Why it's deferred | Design hooks to keep now |
|---|---|---|---|
| **Built-in LLM chat (own API)** | In-app Q&A instead of export-paste; streaming answers | Costs per-token; ties you to a vendor; export-paste already covers the need for free | Keep `buildPrompt()` shared; define the `LLMProvider` interface (§7) so wiring one in is a thin adapter |
| **Multi-user support** | Other people use the tool, each with their own portfolios | Partly done (2026-12-09): each person has a private encrypted vault (§6.1). Still open: per-user localStorage namespace for people sharing one browser profile | Namespace all stored data under a `userId` (still hardcoded to `"me"` locally) |
| **Brokerage auto-sync (aggregation API)** | Connect Fidelity/Robinhood/etc. via SnapTrade/Plaid for structured, auto-updating holdings — no manual CSV | OAuth account-linking, a third party in your credential trust path, cost/limits beyond free dev tiers | Keep the import layer behind a clean `ImportSource` boundary so "CSV file" and "API sync" are just two implementations feeding the same `Holding[]` |
| **Simulation depth** | Richer scenarios (correlated shocks, factor tilts, contributions/withdrawals) | Heavier math/UX; MVP only needs a simple range | Keep simulation math in pure JS, separate from UI |
| **More accounts / asset types** | 401(k), crypto, bonds, international sleeves | Not needed yet | The `account` field is already free-form; `assetType` is extensible |

> Guiding rule for the roadmap: **don't build any of this until the friction is real.** Each item trades simplicity/cost (your P1/P2) for capability. Add only when a specific pain (e.g. "pasting four CSVs every week is annoying") clearly outweighs the added complexity.

---

## 12. Signals — Drawdown & Don't-Chase

> Folded in from the original feature plan (paper-gains-signals-plan.md, Jun 2026), updated to match what is built ([v1-progress-log.md](v1-progress-log.md) Step 8). Code: `src/engine/signals.ts`, `src/hooks/useSignals.ts`, `src/components/signals/`.

### 12.1 Goal and principle
Turn my investing rules into code so the tool watches positions for me. Two signals: **Dip-Buy** (fallen far enough from its recent high to consider adding; my "-30% would-add" rule) and **Don't-Chase** (too close to its high to buy; hard rule: never buy at a high into earnings).
**Default state is QUIET.** Most days show "No signals — execute the plan." The tool exists to reduce how often I look at prices; a firing signal should be rare and meaningful.

### 12.2 Data sources
| Need | Source | Notes |
|---|---|---|
| Current price | Finnhub `/quote` (free, my key in localStorage) | shared with the main quote refresh |
| Adjusted daily history (~14 months) | Yahoo chart API via the Vercel function `/api/history` | browser can't call Yahoo directly (CORS); 1-hour CDN cache; split/dividend-adjusted `adjclose` |
| 52-week high (fallback reference) | Finnhub `/stock/metric` | used when history has < 10 bars; marked `referenceQuality: 'fallback'` |
| Next earnings date | Earnings tab cache (`pg:me:earnings-v2`, Finnhub `/calendar/earnings`) | signals fall back to their own calendar call only if that cache is stale |

- History is cached per ticker in localStorage (~20h). Holdings never leave the browser; only ticker symbols are sent.
- **Local dev:** `npm run dev` has no Vercel functions, so `vite.config.ts` proxies `/api` to the live deployment. Without it every drawdown shows 0%.
- If history AND the 52-week high both fail, the reference high falls back to the current price (drawdown 0%, quality `fallback`). Treat a column of 0% as a data failure, not a quiet market.

### 12.3 Signal definitions
- `proximity = (refHigh − price) / refHigh`; `drawdown = (price − refHigh) / refHigh`.
- **Don't-Chase:** `proximity ≤ chaseProximity` (5%) → `near_high`; plus earnings within `earningsWindowDays` (14) → `high_into_earnings` (hard no). Missing earnings date degrades to `near_high` only.
- **Drawdown tiers** (fully editable list; deepest met tier wins): 0 to −15% normal · −15% `watch` · −20% `approaching` · −30% `trigger`.

### 12.4 Reference-high guards
1. `refHigh = max(adjClose)` over the last `refLookbackDays` (126 ≈ 6 months), excluding the last `refExcludeRecentDays` (3) so a fresh spike can't become its own baseline. Not the 52-week high.
2. **Spike guard:** if refHigh > `spikeGuardMult` (1.4) × its `spikeGuardSmaDays` (50) SMA → `referenceInflated` (⚡); it cannot produce a green light.
3. Adjusted closes only.

### 12.5 "Down ≠ cheap" and the five dip-buy gates
Asset types `stock`, `etf`/`etf_broad` are cash-flow eligible; `commodity`, `crypto`, `thematic_basket` are shown for information but never trigger. The "dry powder may be deployed" green light needs ALL of: at the deepest tier · bucket = Dip-Buy · cash-flow eligible · thesis intact (manual toggle) · reference not inflated.

### 12.6 UI and colors
- Status bar (quiet message when nothing fires), cards grouped by signal, drawdown table sorted by drawdown (no cost-basis gain/loss here on purpose), expandable 5-gate checklist, thesis toggle, bucket and asset-type selectors, editable config panel.
- Colors (Dec 2026, chosen to be clearly different hues): watch **purple**, approaching **orange**, trigger **red**, near high **green**, high + earnings **blue**. Legend reads "trigger · down 30%+". Saved configs with the old amber/orange/green defaults migrate automatically.

### 12.7 Config defaults
`chaseProximity 0.05 · earningsWindowDays 14 · refLookbackDays 126 · refExcludeRecentDays 3 · spikeGuardMult 1.40 · spikeGuardSmaDays 50` (all editable in Signal settings).

### 12.8 Out of scope / later
Later, optional: quarterly "AI-cycle signal lights" (capex guidance, cloud growth, monetization gap, supply discipline) as a manual-input module; a per-position catalyst calendar. Out of scope: daily market commentary or news reaction. The tool is threshold-driven, not a narrative generator.

---

## Appendix A: "Export Snapshot" Sample (the target format to build toward)

> This is the text the user gets after tapping "Export snapshot" — copied to the clipboard and pasted into any chat product. **All numbers are pre-computed by the calc engine**; the LLM only reads and interprets, never computes. The holdings below are illustrative (real values are auto-filled by the app).

```
You are my portfolio sparring partner. Rules:
1) Pragmatic, steady-leaning; concise and direct, with rationale.
2) Never compute or fabricate any number. Use only the values present in the snapshot below.
3) Do not decide for me; this is not financial advice. You may flag concentration and risk.

Here is my current portfolio snapshot (JSON, numbers already computed):
{
  "asOf": "2026-01-01",
  "totalValue": 50000,
  "dayPnL": 250,
  "totalPnLPct": 15.0,
  "positions": [
    { "ticker": "VTI",  "value": 25000, "weightPct": 50.0, "account": "Taxable",      "type": "etf" },
    { "ticker": "AAPL", "value": 10000, "weightPct": 20.0, "account": "Roth+Taxable", "type": "stock" },
    { "ticker": "BND",  "value": 7500,  "weightPct": 15.0, "account": "Taxable",      "type": "etf" },
    { "ticker": "VXUS", "value": 5000,  "weightPct": 10.0, "account": "Roth",         "type": "etf" },
    { "ticker": "CASH", "value": 2500,  "weightPct": 5.0,  "account": "Roth",         "type": "cash" }
  ],
  "sectorWeights_afterETFLookThrough": [
    { "sector": "Tech",        "weightPct": 35.0 },
    { "sector": "Bonds",       "weightPct": 15.0 },
    { "sector": "Financials",  "weightPct": 10.0 },
    { "sector": "Other",       "weightPct": 40.0 }
  ],
  "accounts": [
    { "account": "Taxable", "weightPct": 75 },
    { "account": "Roth",    "weightPct": 25 }
  ],
  "concentrationFlags": [
    "Largest single position VTI at 50.0% (broad index fund)",
    "AAPL spans Roth + Taxable, 20.0% combined"
  ]
}

My question: If tech sells off 20% overall, roughly how much do I lose? Should I be worried?
```

**Three-part structure:**
- **Rules preamble (top)**: fixed, hardcoded; constrains the LLM to not compute, not give financial advice, stay concise.
- **Snapshot JSON (middle)**: generated by `buildPrompt()` from your latest holdings. `concentrationFlags` is the gold — judgments like "Tech 55% over threshold" are computed in code, and the LLM just narrates them; this is where it's least likely to err.
- **Question (bottom)**: a preset question or your free-text input.

**Reuse point**: this same text is what "export + paste" copies, and what "built-in chat" later sends to the API — so `buildPrompt(snapshot, question)` is **written once and reused by both paths**; upgrading or swapping LLM providers requires no rewrite.

---

## Summary (one line)
**Keep the data layer free, boring, and degradable; do the math in testable pure JS; default AI Q&A to "export + paste" (zero cost, your existing subscription, any LLM swappable), with built-in chat only as an optional upgrade; pick one restrained-but-characterful aesthetic and commit.** Hold to these and the tool will be "free, durable, and good-looking" — and something you actually want to open every day.

> ⚠️ This tool is to support your own thinking; it is not financial advice. Final decisions and risk are yours.
