# Paper Gains AI: product goal and roadmap

This is the north star for the team. Poppy checks every iteration against it, and the owner
changes it when the direction changes.

## Vision

**One private place to see all your investments, understand the companies behind them, and
talk them through with an AI, without handing your data to anyone.**

## Why this product (the edge)

Plenty of personal finance apps track positions. Paper Gains is different in three ways:

1. **All brokerages in one view.** Holdings from several brokerage accounts are merged, so true
   concentration and allocation show up across accounts, not one account at a time.
2. **Talk it through with an AI.** The app turns your portfolio, profile, and earnings data into
   a structured conversation with an LLM about whether and how to adjust positions.
3. **Private and safe by design.** Data is encrypted on your device. Sync and backups are
   end-to-end encrypted, so the server holds only ciphertext. Google sign-in is for identity only,
   and nothing is sold or shared.

Every feature should strengthen at least one of these. A feature that weakens privacy is out,
however useful.

## Who it's for

A **learning, long-term investor**: someone interested in investing, who holds individual stocks
and ETFs, often in more than one brokerage, and wants to understand the businesses they own.

- Cares about **fundamentals**: are earnings beating consensus, how is the company growing,
  what do analysts expect.
- Is **not** a trader, and doesn't want to read technical charts or follow daily price moves.
- Wants **plain-language explanations** of what a number means and why it matters.
- Is protective of financial data.

When in doubt, design for someone who is smart but new: explain, don't assume jargon.

## Product principles

1. **Privacy first.** Data stays on the device or is end-to-end encrypted. No tracking.
2. **Explain, don't just show.** Every metric has a plain-language "what this means".
3. **Less manual work every release.** Reduce steps to get data in and keep it fresh.
4. **Long-term focus.** Favor fundamentals and quarterly results over intraday signals.
5. **The AI advises; the user decides.** The app informs decisions. It never trades.

## Roadmap

Themes, not promises. Poppy picks iterations from **Now** first, and proposes moving items between
columns as Rose's reviews and the owner's feedback come in.

### Now: make it easy to get started and stay current
- **Built-in investment buddy (v3.0.0, released 2026-12-21):** a chat
  panel inside the app that knows your portfolio and answers decision questions, for invited members
  only. Details and the privacy choice for the AI provider are in [ideas.md](ideas.md).
- **Rename accounts (v2.2.0, approved 2026-12-19):** rename from the account tab, logged and
  undoable; re-imports under the old name land in the renamed account.
  Plan: [iterations/v2.2.0.md](iterations/v2.2.0.md).
- **Watching vs holding (v2.3.0, released 2026-12-21):** tickers on the watchlist get a daily price and
  analysis, clearly marked as watching, apart from what you own. M1 price and 52-week position,
  M2 earnings and signals. Plan: [iterations/v2.3.0.md](iterations/v2.3.0.md).
- **Clean new look (v4.0.0, released 2026-12-23):** left menu, decision board beside the holdings,
  sections that collapse and hide. Plan: [iterations/v4.0.0.md](iterations/v4.0.0.md).
- **Update holdings by telling or showing (v4.2.0, planned, approved 2026-12-23):** type trades in
  plain words (read in the browser, no AI), or opt in to import a holdings screenshot.
  Plan: [iterations/v4.2.0.md](iterations/v4.2.0.md).
- **v4.5.0, Help new members get started** (released 2026-12-23;
  plan: [iterations/v4.5.0.md](iterations/v4.5.0.md)): a gentle investment profile reminder,
  ready-made suggestions and optional AI help to fill it in, and first-visit polish.
- **v5.0.0, Phone layout + Simplified Chinese** (approved 2026-12-23, in progress;
  plan: [iterations/v5.0.0.md](iterations/v5.0.0.md); MAJOR, one release, then shared for real user
  feedback). Phone layout is built first inside it so the Chinese text is fitted once. Chinese sits
  alongside English with a language switch in Settings; the buddy, Ideas and AI profile drafts answer
  in the chosen language, and privacy notices are translated with the same care.
- Guided first-run: walk a new user from empty state to a useful dashboard in minutes (v4.5.0 is
  the first step).
- Import from more brokerages (e.g. Schwab, Vanguard CSV formats) beyond Fidelity.

### Next: understand the companies you own
Not yet approved to build, except v4.3.0 and v4.4.0. (The phone layout moved to Now, in v5.0.0.)

- **v4.3.0, Understand what you own** (approved 2026-12-23, in progress;
  plan: [iterations/v4.3.0.md](iterations/v4.3.0.md)):
  - Plain-language earnings view: "beat or missed, by how much, and does it matter?"
  - Company snapshot per holding (growth, margins, valuation), explained simply.
  - Portfolio health check: concentration, sector balance, and overlap across accounts.
- **v4.4.0, Put your dry powder to work** (approved 2026-12-23, in progress;
  plan: [iterations/v4.4.0.md](iterations/v4.4.0.md)): an Ideas view under Analytics with companies
  and funds to research for your uninvested cash, based on your holdings (and profile, if you choose),
  each with its reason, its risk and market data. Ideas to research, not orders.

### Later: stay on top with less effort
- Alerts and digests (e.g. upcoming earnings for what you own).
- Goal tracking against the investor profile (allocation targets, rebalancing suggestions).
- Direct, read-only brokerage connection, if one can be done without weakening privacy.

Roadmap reviewed at the v2.0.0 release: sync and keyless market data moved to done, the buddy
moved to the top of Now, and the Finnhub-setup item was dropped because members no longer need a key.

## How we know it's working

- **Time to first useful dashboard** for a new user goes down.
- **Manual steps** to refresh holdings and prices go down release over release.
- **Every metric shown has an explanation** a beginner can follow.
- **Zero privacy regressions**: no new place where data leaves the device unencrypted.
- **Quality**: tests pass on every release, and Rose finds no High issues at launch.

## Already done

**v2.1.0 and v2.1.1**
- Record a buy or sell in one step, a "Recent changes" history (trades, edits, removals, CSV
  imports) with undo of the last change, and a fix for false "different data" prompts after a reload.

**v2.0.0**
- Sync: sign in with Google, encrypted data follows you across devices (passkey, passphrase or
  recovery key; "remember this device"). Invite-only, at most 5 members.
- Keyless market data: members get live prices and earnings with no Finnhub key of their own;
  the demo's tickers are open to everyone.
- Demo and auto-load: the demo portfolio works signed out, and Portfolio, Earnings and Analytics
  load their data on opening, with a Retry for failures.

**v1.x**
- Fidelity CSV import, manual entry and edits, live quotes, earnings vs consensus, signals and
  drawdowns, watchlist, investor profile and AI prompt export, and encrypted backup (v1.0.0).
