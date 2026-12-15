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
3. **Private and safe by design.** Data lives in your browser. Backups and sync are end-to-end
   encrypted. No account is required, and nothing is sold or shared.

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
- Guided first-run: walk a new user from empty state to a useful dashboard in minutes.
- Simpler Finnhub setup: clearer steps, or a way to see useful data before adding a key.
- Easier buy/sell updates: record a trade in one short step, with clear history of changes.
- Import from more brokerages (e.g. Schwab, Vanguard CSV formats) beyond Fidelity.

### Next: understand the companies you own
- Plain-language earnings view: "beat or missed, by how much, and does it matter?"
- Company fundamentals summary per holding (growth, margins, valuation), explained simply.
- Portfolio health check: concentration, sector balance, and overlap across accounts.
- Better AI conversations: richer, well-structured context, and built-in chat as an option.
- Effortless private sync: sign in once and your data follows you across devices, still
  end-to-end encrypted, with no database or passphrase setup for the user (see ideas.md).

### Later: stay on top with less effort
- Alerts and digests (e.g. upcoming earnings for what you own).
- Goal tracking against the investor profile (allocation targets, rebalancing suggestions).
- Direct, read-only brokerage connection, if one can be done without weakening privacy.

## How we know it's working

- **Time to first useful dashboard** for a new user goes down.
- **Manual steps** to refresh holdings and prices go down release over release.
- **Every metric shown has an explanation** a beginner can follow.
- **Zero privacy regressions**: no new place where data leaves the device unencrypted.
- **Quality**: tests pass on every release, and Rose finds no High issues at launch.

## Already done (v1.0.0)

Fidelity CSV import, manual entry and edits, live quotes, earnings vs consensus, signals and
drawdowns, watchlist, investor profile and AI prompt export, and encrypted backup and sync.
