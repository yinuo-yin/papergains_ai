# Changelog

All notable changes to Paper Gains AI are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

How to read version numbers (`MAJOR.MINOR.PATCH`):

- **1.1.0** (MINOR): one agent-team iteration that adds features. Old data keeps working.
- **1.1.x** (PATCH): bug fixes to 1.1.0, nothing new to learn.
- **2.0.0** (MAJOR): a change that breaks saved data, backups or CSV imports, or a product launch the owner chooses.

Each iteration's plan and review live in `docs/iterations/`. See
[docs/agent-team.md](docs/agent-team.md) for how the team works.

## [Unreleased]

## [5.6.1] - 2026-12-30

### Added
- Playground: a "Pretend sell" button next to "Pretend buy", with a list of pretend holdings to pick from.

### Changed
- On the Playground tab, picking an account (or All accounts) opens its Portfolio page.

### Fixed
- Typed trades can put the ticker first, as in "bought AAPL, 30 shares at $31.955".
- "Invested" says how many holdings are left out for lack of a quote.
- A cash line listed twice on a screenshot is counted once.
- A year in an account name, such as "Target 2045", is no longer masked for the buddy. An ending that could
  be account-number digits, such as the "2045" an import adds to tell accounts apart, is still masked.
- The buddy's summary says how many holdings are left out of "invested" for lack of a quote.

## [5.6.0] - 2026-12-29

### Changed
- The buddy now sees every account, whatever page is open: each account by name with its strategy, cash and holdings, market figures once per ticker, and which page you are on. "Share amounts with the buddy" is now "Share amounts and account names" (on by default); account names and per-account holdings go to Anthropic while it is on, with account-number digits masked ("Roth IRA 4821" is sent as "Roth IRA ****"). Off, it gets the combined portfolio in percentages. You are asked to accept the new notice.

### Fixed
- Screenshot import works out average cost from a per-share figure that cannot be the price, as in phone views with no price column, and flags a figure it cannot place.
- Screenshot import takes cash from the money market or core position line before "cash available" figures, and lists the cash lines it read.
- Text the buddy writes before looking a stock up is kept in the answer.
- "Clear all data" also removes cached price history, signals and earnings.
- A saved playground can still be opened when you have no holdings.
- Choosing the free test AI starts a new chat while sharing is on, so earlier answers with names or amounts are not sent to it.
- A holding with no price yet shows "—" instead of $0.00 and a total loss.
- The Today total says how many holdings it leaves out for lack of a quote.

## [5.5.0] - 2026-12-28

### Added
- "Share amounts with the buddy" switch, on by default: shares, dollar values, cost and cash go to the buddy. Account names are never sent. You are asked to accept the new notice.
- The buddy can look up a stock's public figures by ticker.
- The buddy sees price, day change, 52-week range and earnings for held and watched stocks, as far as they are loaded.
- Screenshot import can set the account's cash from the cash lines in the picture (buying power is left unticked), and flags rows with no cost.

### Changed
- The buddy gives a clear lean (hold, trim, add or wait) with reasons and the main risk.
- "Try in playground" shows only for tickers the buddy suggests buying or adding.
- Invested and Return on invested leave out positions without a cost and say how many.

### Fixed
- One position without a cost no longer blanks Invested and Return on invested.
- Screenshot import reads cost from tables without column headings more often.
- Today on each holding follows live prices, so the rows add up to the total.

## [5.4.1] - 2026-12-28

### Fixed
- Record buy/sell asks for a price for a ticker with no price anywhere, so it is not added as worth $0.00.
- Pressing Enter saves the Record buy/sell form.
- "Clear all data" also removes decision labels, thesis ticks, your Finnhub key and the menu name, and the warning now lists everything it removes.
- CSV files ending ".CSV" are accepted, and "1,000" in a backup file is read as 1000.
- The sample cash holding's name is shown in Chinese.
- The health check's title counts the companies it adds up.
- One term each in the wording: "Paper Gains", and "概览" in Chinese.
- Days to earnings match the Earnings tab, and the warning stays on the report day.
- Import checkboxes, account name boxes, cash choices and passphrase boxes have labels.
- A faster first load: charts and rarely used tabs load when first opened.
- "Clear all data" pressed during an autosave can no longer lose its mark and bring old holdings back.
- A company's name and industry come from one Finnhub request, so opening the app makes fewer calls.
- Tab stays inside windows on Safari before 17.4.
- A new ticker recorded into a demo account is removed with the demo.
- The Import window says to sign in or unlock for screenshot import when that is what is needed.
- "Copy invite message" shows "Copied".
- Ideas keeps a separate "Look for" choice for one account and for all accounts.
- A typed amount marked both "at" and "total" asks which it is.
- A removed account's ideas no longer return under a reused name, and renaming while ideas load keeps them.
- Scorecards say how many companies they compare with, empty Finnhub replies are retried, and a very short list of candidates is filled up.
- The Playground says when price history is missing, refuses to buy a ticker that stopped trading, and keeps showing your saved playground.
- Choosing between this browser and the cloud keeps past ideas from both and says what happens to the playground.
- Past ideas say to sign in or unlock when that is why a price is missing.
- A misplaced comma, as in "1200,50", is refused instead of read as 120050, including in the Playground, the review rows and backup files.
- Pressing the selected toggle in Update cash keeps the amount.
- A cash row can be edited as a holding again, from Update cash.

## [5.4.0] - 2026-12-27

### Added
- **Update cash** window: set an account's cash to a new total, or add or take out an amount. It opens from the Portfolio holdings header and the Ideas "cash waiting" card. Changes to your own cash show in Recent changes and can be undone.

### Changed
- Editing a cash row opens Update cash instead of the holding editor.
- When Ideas finds no cash recorded, it now points to the Update cash button.

### Fixed
- With sync on, "Clear all data" now clears the cloud copy too; if it can't, you are asked which copy to keep instead of the old holdings coming back on their own.
- Buying more of a holding with no average cost no longer counts the old shares as free and shows a false gain.
- Signals say "No price history" instead of "near high" when there is nothing to compare the price with.
- Signals now follow the current price without pressing Refresh signals.
- The Summary's sectors now match the health check's.
- A buy bigger than the account's cash now says the cash will not change, and offers to update it.
- A minus sign or other stray text in shares, price, cost or cash amounts is now refused instead of silently dropped.
- Record buy/sell and Watching now refuse text that is not a ticker, and a ticker can't be watched twice.
- Selling all of a fractional holding now removes the row.
- Emptying "Average cost" when editing a holding now removes the cost.
- The same ticker added twice to one account is now one row, so Edit and selling see all of the shares.
- A CSV import with two accounts of the same name keeps them apart, and Import waits until the names differ.
- "Record only the cash to invest" now says why it refuses text or more than 100%.
- Recording an older trade no longer replaces the holding's current price.
- A click outside a window no longer discards what you typed.
- The CSV file picker can now be reached with the keyboard.
- Tab now stays inside an open window.

## [5.3.0] - 2026-12-27

### Added
- "How past ideas did" at the top of the Ideas tab: every company or fund the Ideas list has shown you, with its price change since that day next to VOO's, and a summary of how many are ahead. Ideas sets still saved on a device are added with their own dates. Only the ticker, name, sector, kind and date are kept; they sync in the encrypted vault and are never sent to the AI. The Playground page links to it.

### Changed
- A difference only in that list of past ideas does not ask which copy of your data to keep: the two lists are merged, each name keeping its earliest date.

## [5.2.0] - 2026-12-26

### Added
- Playground: a new page for trading with pretend money, starting from all or part of your cash. Buy and sell by dollars or shares at the latest price, see holdings, gain or loss by source (from Ideas, from the buddy, your own pick), the trade history, and a chart against the same cash put in VOO. Stock splits are applied; dividends, fees and taxes are left out. It is kept apart from your real holdings, synced in the encrypted vault and never sent to the AI. With sample data only, it is not saved.
- "Try in playground" on every idea card, and under a buddy answer for each ticker it names (up to 5).
- `/api/history` also returns split-adjusted closes and stock splits, and takes an optional start date.

### Changed
- The buddy is asked to give the ticker when it names a company or fund.
- VOO is one of the demo tickers that signed-out visitors can price.

### Fixed
- Price history for class shares such as BRK.B.
- Playground start: choose a share of your cash or type a custom amount.

## [5.1.0] - 2026-12-25

### Added
- Ideas grade each company against the sector peers on our list: growth, profitability, debt (not for Financials) and value, with the figures behind each grade. The AI picks from the top scorers. Needs the site's Finnhub key; without it, or if too few figures arrive, ideas come back without a scorecard.
- "What could go wrong" with each pick, from a second AI request that is sent only the picks and their public figures and grades. If it fails, the card shows "Main risk" as before.

### Changed
- "Best fit for me" shortlists from the two thinnest sectors (was four) when their figures are available.
- On a scored card the scorecard replaces the company snapshot. Fund cards say "Broad fund: no company scorecard".
- The Ideas notice and disclaimer describe the public figures, grades and second request.
- Idea text no longer stops mid-word: long text ends at its last full sentence, and the AI is asked to keep it short.
- Ideas are written in English and Simplified Chinese at once, so switching language shows the same ideas straight away, without asking again.

## [5.0.1] - 2026-12-24

### Fixed
- A typed trade with a dollar amount that does not say "per share" or "total" (such as 买入 10 股 AAPL 2000美元) now asks which it is, and is not saved until you pick.
- Renaming an account keeps its saved ideas.
- Error messages on screen change language when you do.
- A screenshot that could not be read no longer uses one of the day's 10. Failed tries are still limited to 10 an hour and 30 a day.

## [5.0.0] - 2026-12-24

### Added
- On a phone, the language switch is also at the bottom of the More menu.
- Phone layout: a bottom bar (Portfolio, Earnings, Analytics, More), with accounts, profile, sync and settings under More.
- On screens narrower than 1024px, holdings and earnings rows show as cards. Holdings can be sorted, and a tap opens the details and actions.
- Simplified Chinese screens, including privacy notices and errors. The app starts in Chinese when the browser is set to Chinese; switch in Settings or on the first screen. The choice stays on this device.
- Earnings verdicts, health check, What stands out, company snapshot, mix lines, profile picks and new Recent changes entries are written in the chosen language. Earlier entries, ideas, chats and profile text stay as written.
- The buddy, Ideas, profile drafts and the copied "your own AI" prompt ask for Chinese answers when Chinese is chosen. The only new thing sent is the language code.
- Record buy/sell reads simple Chinese trades, such as 买入 10 股 AAPL 价格 190.

### Fixed
- Ideas follow the selected account: cash waiting, sector shares, mix lines, the What stands out cash line and what is sent to the AI are worked out within that account. A switch on the Ideas view goes back to all accounts, ideas are kept for each, and the sets left today are shown. A single account asks only when you press the button.

### Changed
- On a phone, cash, refresh, customize and sync sit under one Options button. Desktop looks the same.
- Buttons, links and boxes are easier to tap, windows stay clear of the iPhone keyboard and screen edges, and explanations that needed hovering also open on tap.
- The invite message no longer says the app works best on a computer.
- The profile draft privacy check also stops full-width digits, ￥ and ＄, and amounts like 5万 or 3000元.

## [4.5.0] - 2026-12-23

### Added
- Members can press "Help me fill this out" in the profile, answer four short questions and get a draft to edit. Only those answers go to the AI, after you agree, and nothing changes until you press Save. Up to 5 drafts a day.
- The investment profile has tap-to-pick choices that write a sentence you can edit, so you don't have to start from a blank box.
- A small reminder on Portfolio asks members with a blank profile to fill it in. "Not now" hides it for two weeks, and a second time for good.
- New members with no holdings yet see three steps: profile, holdings, then the buddy and Ideas.
- A screenshot from Robinhood, Fidelity or another brokerage is now the first import choice. It can create a new account, including your first one.
- The site owner can copy a ready-made invite message next to a new code.

### Changed
- The front page tells people with an invitation where to sign in, and account setup is three numbered steps.
- Setup warns you if this browser already holds holdings or a profile that would go into the new account.
- The first real holding you add removes the demo.
- The profile window saves as you type, shows one main form, and folds the per-account boxes away.
- Import shows how to download your file first, says which brokers work which way, and calls "dry powder" cash to invest. Adding cash by hand asks only for the amount.
- With a blank profile, the buddy and Ideas offer to add one instead of a tick box. Ideas avoids what your profile says to avoid, as far as the AI follows it.

### Fixed
- Closing the profile window with Escape no longer loses what you just typed.
- The note for having no cash in Ideas now points to Record buy/sell, which can't replace an account by mistake.
- The import window no longer jumps back to its first step after your first import.

## [4.4.0] - 2026-12-23

### Added
- A server route that asks Claude for companies or funds to research with your uninvested cash, picked from a fixed list. It gets percentages and tickers only, is for members, and allows 5 sets a day.
- Analytics has a new Ideas view: your uninvested cash by account, which sectors are thin or crowded, and, for members, 3 to 5 companies or funds to research with why each fits, its main risk and company figures. Add one to your watchlist or ask the buddy about it.
- Before the first set of ideas a notice says what is sent. Ideas refresh once a day or after your holdings change, and the last set is kept in this browser only.
- Ideas counts as cash your cash lines (including the amount to invest entered at import) and money market funds such as SPAXX or VMFXX.
- "What stands out" tells you when you have cash waiting and links to Ideas.

## [4.3.0] - 2026-12-23

### Added
- The Earnings tab says in plain words how each company's latest quarter went against analysts' estimates, and whether it is worth a look.
- Opening a row there shows a company snapshot: growth, margins and valuation, each with a one-line explanation. Figures the free data plan doesn't have say so.
- A portfolio health check on the Analytics tab flags one company at 20% or more, your five largest at 50% or more, or one sector at 40% or more, and lists what you hold in more than one account. It runs in your browser.
- A "What stands out" card on the Portfolio tab lists up to four points from the health check and recently loaded earnings, each with a link to the details. You can hide it in Customize.
- A "Snapshot" button on each company's row in Holdings opens its snapshot and latest earnings result.

### Changed
- The portfolio health check is at the top of the Analytics tab.
- "Concentration" is now "Portfolio health check", with broader sector names taken from each company's industry.

## [4.2.0] - 2026-12-23

### Added
- "Record buy/sell" has a "Type it" choice: write one trade per line, such as "bought 10 AAPL at 190 in Roth", check each row, then save them all with one Undo. It works entirely in your browser, with no AI, and the text you type never leaves it.
- Members can import holdings from a screenshot (opt-in, asked once per device). The picture goes to Anthropic's Claude; you check new and changed rows before saving, nothing is ever deleted, and one Undo reverses the save. Up to 10 a day.

### Changed
- The holdings "Update CSV" button is now "Import", since it opens both CSV and screenshot import.

### Fixed
- Recording a buy without a price no longer lowers the average cost.

## [4.1.0] - 2026-12-23

### Changed
- The investment buddy now runs on Anthropic's Claude Haiku 5.5 instead of Google's free Gemini models, so it is no longer turned away when Google is busy. What it is sent is unchanged: percentages and tickers, plus profile text only if you opt in.
- The one-time notice now describes Anthropic, so members see it once more.

### Added
- When the buddy's prepaid AI credit runs out, it says its budget is used up instead of a generic error.

- The site owner can switch the buddy to free Gemini for testing, to save credit. Members never see the switch, and the server refuses Gemini for anyone else. A warning says Google may keep and read those chats; New chat switches back to Claude.
- New settings: `ANTHROPIC_API_KEY` (required for the buddy) and optional `ANTHROPIC_MODEL`. `GEMINI_API_KEY` is now optional, for the owner's testing only.

## [4.0.0] - 2026-12-23

### Added
- Every section on the three pages collapses, and "Customize" hides or shows it. The left menu collapses to icons. Choices are remembered on that device only.
- A "Decision" menu on each stock and ETF row marks it for the board without dragging.
- A sector bar in the summary card.
- "Settings" in the left menu holds the display name, Export and Clear all data.

### Changed
- New look on every screen: white cards on light gray, one font, one button style, larger text with better contrast.
- Portfolio, Earnings, Analytics and your accounts are now in the left menu.
- The decision board sits in a side panel beside your holdings and shares it with the buddy. It stays in view while you scroll and can be hidden. Dragging uses the whole row and works while the page is scrolled.
- On touch screens, use the "Decision" menu instead of dragging.
- "Recent changes" is a collapsed section at the bottom of the Portfolio page.
- Sector concentration shows as bars instead of a donut.

### Removed
- "+ Quick entry" and its Add/Remove shares tab. Use "Record buy/sell" for trades; edit a holding from its row.

## [3.2.0] - 2026-12-23

### Added
- "Record buy/sell" has a "Trade date" field, today by default. Future, empty and pre-1970 dates are refused.
- Tap a date in "Recent changes" to change it. Only the date changes, and the list keeps its order.

### Fixed
- "Record buy/sell" and "+ Quick entry" start on the account page you are on, not the first account.

## [3.1.0] - 2026-12-22

### Added
- "Ask" on each stock and ETF holding opens the buddy with an editable question naming only that ticker. Nothing is sent until you press Send.
- On screens below 1024px, "Ask" and the buddy panel's controls are at least 44px to tap.

### Changed
- The buddy opens as a panel beside your holdings (full screen below 1024px) instead of a pop-up window. The chat, unsent text and profile checkbox stay when you close it, until you press "New chat", reload, lock, sign out or forget the device. "What the buddy sees" and "Edit investment profile" sit under the question box.
- The panel has two clear tabs, "Buddy" and "Use your own AI", a bolder title and a visible "New chat" button.
- The investment profile is no longer edited inside the panel. "Edit profile" opens the same window as the sidebar's "Investment profile" button.

## [3.0.0] - 2026-12-21

### Added
- `/api/chat`: the server side of the investment buddy. Members only (closed when sign-in is not configured), answers from Gemini with a key that never reaches the browser, with limits on question, turns and answer length, and plain error codes. No chat text is stored or logged.
- De-identified buddy context (`src/engine/buddyContext.ts`): tickers, weights, sector mix, gain/loss percentages, decision-board labels, watched tickers and public earnings facts only. No dollar amounts, share counts, cost basis, account names, cash or activity log. The investor profile is included only when asked.
- The buddy chat panel ("Chat with the buddy"): suggested questions, answers as plain text with Stop and Retry, a "What the buddy sees" preview of the exact text sent, and an opt-in checkbox (off by default) to also share profile text. A one-time "I understand" notice is kept on this device only, tied to a notice version, and cleared by Forget. A short privacy note stays under the input. The chat lives in memory only.
- Signed-out, demo and non-member visitors see the panel locked with a sign-in or invitation message, and never call `/api/chat`.
- Per-member limits on `/api/chat`: 20 questions an hour, 60 a day and one at a time, counted per verified member in server memory (best-effort per instance; Gemini's free quota is the hard limit). A refused request makes no Gemini call and answers `rate-limited` (429) with `retryAfter` and a `Retry-After` header; the app says "try again in N minutes". After each answer the chat pauses briefly so a double click cannot send twice.
- Docs: README section on the buddy (members only, what is sent and never sent), `GEMINI_API_KEY` and `GEMINI_MODEL` in `docs/setup.md` and `.env.example`, with the tip to create the key in a project without billing.

### Changed
- Buddy answers no longer stop mid-sentence: Gemini's hidden "thinking" was using most of a 1024-token budget, now 8192. If an answer still hits the limit it ends with a note to ask the buddy to continue.
- Buddy answers show **bold**, *italic*, headings and lists instead of raw `**` marks. Rendered as plain React elements, never as HTML.
- Free-tier Gemini models often answer "high demand" (503). The buddy now walks down a list of free models (busy, slow or missing ones are skipped) before showing "buddy unavailable" with a short code such as `tried-503-503-404`.
- The buddy's fixed rules are now added by the server, so they cannot be edited out of the request. The "What the buddy sees" preview still shows the rules and the summary.
- Earnings in the buddy summary read "EPS estimate 2.40" instead of "consensus EPS 2.40".
- Where sign-in is not configured, the buddy panel says it is not set up on this copy of the app instead of showing a Sign in button that does nothing.
- The copy-prompt fallback is now "Copy prompt for your own AI" and no longer opens claude.ai for you; the old "Chat with Claude" redirect is gone.

### Breaking/notable
- Nothing changes in saved data or backups. `/api/chat` needs `GEMINI_API_KEY` (and `FIREBASE_PROJECT_ID`); without them the buddy is unavailable and everything else works as before.

## [2.3.0] - 2026-12-21

### Added
- Watched tickers now show price, today's change, company name and a 52-week bar with plain words ("near its yearly low") in the Add Watch column, marked "Watching". They load on open when missing or older than 15 minutes (once per ticker per session) and with Refresh. A watched ticker you also hold shows "Held" and is not fetched.
- Watching is capped at 15 tickers, with a message at the cap.
- Watch prices load only after holdings quotes, in batches of 5, at most 20 calls a minute. A busy answer (429) stops loading with "try again in a minute". Signed out, demo tickers load and others show "Sign in for live prices".
- Watch data is cache only, in its own key `pg:me:watch-data`: not synced, not in the portfolio, cleared by Forget and Clear all data.
- A separate "Watching" section in Earnings (next report, last results, consensus) and in Analytics (signal badge and earnings warning, same plain-language notes), marked "not part of your portfolio". Watched tickers never count in totals, signal counts, alerts or the copy-prompt, and held tickers are never fetched twice.
- Watched earnings load after holdings earnings and watch prices, on the same 20-calls-a-minute watch limiter; a 429 stops them with "try again in a minute".

### Changed
- Clear all data now also removes the watchlist and its cached prices (it used to leave them in the browser).
- Signed out, once one non-demo watched ticker needs sign-in the rest are skipped without a call; demo tickers still load.

## [2.2.0] - 2026-12-19

### Added
- Rename an account from its tab (hover, then the pencil). Empty, over-40-character and duplicate names are refused. All holdings and the selected tab follow the new name, and the investment profile answers for that account move with it. Demo-only accounts have no Rename.
- Renames show in Recent changes ("Renamed X to Y") and can be undone as the last change; undo refuses if the account was changed since.
- Importing a file that uses an account's old name pre-fills the renamed account, so it updates instead of creating a duplicate. This uses a new synced key, `pg:me:account-aliases` (names only; backup `schema` stays 1).

### Fixed
- The "can't be undone" message in Recent changes now disappears when the log changes.

## [2.1.1] - 2026-12-18

### Fixed
- Reloading after a CSV import no longer shows the "This browser and your cloud vault hold different data" prompt when nothing was edited. Page loads and quote refreshes no longer change the saved timestamp, and unlock ignores it.

## [2.1.0] - 2026-12-18

### Added
- "Record buy/sell": a short step (Buy or Sell, ticker, account, shares, optional price) that shows in plain words how cash in the account changes, then updates shares, average cost and cash like before. Selling more than you hold is refused with a clear message.
- "Recent changes" list under Holdings (newest first, date and one line) for trades, edits and removals of a holding, a ticker or a whole account. Demo holdings are not logged. History is kept per device (not merged across devices), up to 200 entries.
- New vault key `pg:me:activity` is part of backups and sync; backup `schema` stays 1, so older backups and older app versions still open.
- CSV imports are logged with a summary such as "Fidelity import: 2 new, 1 sold out, 3 changed" (price moves alone do not count as changed).
- "Undo last change" in Recent changes undoes the newest trade, edit, removal or import. It works only while the affected holdings still match what that change left; otherwise it says "These holdings changed since, so this can't be undone" and does nothing. Undoing removes that line from the list. Undo is not kept after a reload or a restore.

### Changed
- The buy/sell math moved into `src/engine/trade.ts` with identical behavior; the cash tests now run against the real code.
- Holdings updates now build on the latest list, so two updates in one moment (such as an import of several accounts) no longer overwrite each other.

### Fixed
- A backup or cloud copy that holds only a Recent changes log (no holdings) counts as empty on first sign-in, so it no longer triggers the "which copy to keep" prompt.

## [2.0.0] - 2026-12-17

> **Breaking/notable:** market data on the live site now needs an invited member's sign-in (the demo's own tickers stay open to everyone). The vault envelope stays `version: 1`, so old backups and cloud vaults still open.

### Added
- Hosted, end-to-end encrypted sync: sign in with Google (identity only) and your data follows you across devices. Data is encrypted in the browser with your passphrase, a passkey or the recovery key; the server holds only ciphertext. Needs `VITE_FIREBASE_*` config; without it the app works as before with encrypted backup files only. See [docs/setup.md](docs/setup.md).
- Header sync status ("Synced 2 min ago", "Saving…", "Not signed in", "Reload to merge") and a visible Sign in button for signed-out visitors, who still use the demo and local mode.
- First-run sync dialog opens by itself after Google sign-in: choose a passphrase and save the recovery key (new device: enter the passphrase or recovery key and your data loads). Setup is two steps (sign in, then passphrase and recovery key).
- Google sign-in starts from a tap in a popup and falls back to a redirect when the popup is blocked (iPhone Safari, in-app browsers). A failed sign-in shows its message with Try again, and closing the popup is not an error.
- Sign out asks whether to keep data on this device or forget it (clear local data), and is available from every sync step.
- Passkey unlock: in Backup & sync add a passkey, then unlock with one fingerprint or face check. It uses the WebAuthn PRF extension to wrap the same data key, stored as an optional `passkeys` list in the vault envelope (still `version: 1`; old files and old code are unaffected). Passphrase and recovery key keep working. Browsers without PRF say "This browser can't unlock with a passkey" and save nothing. Passkeys work on one web address only, so preview and live sites have separate passkeys. A passkey can be removed; removing the last way in is blocked.
- "Remember this device" (opt-in checkbox on the unlock screen, with a warning): keeps the data key wrapped by a non-exportable browser key, so this browser opens the vault without a passphrase. "Forget this device" in Backup & sync.
- Adding another device: the unlock screen explains the steps in plain language (signed in, unlock with passkey, passphrase or recovery key, then add a passkey or remember this device) and stays open after a typed unlock so the passkey offer is visible.
- Invite-only accounts: after Google sign-in, a new user enters an invitation code from the owner (otherwise they are told to ask for one). The demo and local mode stay open to everyone. At most 5 seats, counting the owner; the cap is enforced by the owner screen (Create is disabled while working and the seat count is reloaded first), not by the rules. Codes are 12 characters (ABCD-EFGH-JKLM).
- Owner-only Invites section in Backup & sync: create a one-time code (shown once; only its hash is stored) with an optional label (up to 40 characters), see "3 of 5 seats used", revoke open codes and remove members. The member list shows the label of the invite each member used.
- `firestore.rules`: `members/{uid}` and `invites/{hash}`; the code is checked by the rules in one batched write, and vault access requires membership. Set the owner uid in `ownerUid()` before deploying; `VITE_OWNER_UID` is optional (without it the app detects the owner by an owner-only read).
- Entering a code refused with permission-denied says it may also mean the site's rules aren't set up yet.
- Members-only market data: when `FIREBASE_PROJECT_ID` is set, `/api/finnhub` and `/api/history` need `Authorization: Bearer <Firebase ID token>` of a member (401 for no or bad token, 403 for a non-member). With the variable unset the API stays open, as before. The demo's own tickers stay open to signed-out visitors, so the demo keeps live prices. Optional `FIREBASE_OWNER_UID` skips the owner lookup.
- Signed-out visitors asking for a non-demo ticker see "Sign in for live prices" in the header instead of the own-key prompt; the app sends the signed-in member's ID token with market data requests.
- Opening the Analytics tab loads price history for positions that lack it or are stale; reopening within the cache window makes no calls. Refresh Signals stays.
- Tickers that fail to load (Analytics history or Earnings) are tried once per session, not on every tab reopen. The error banner has a Retry button that clears the failures and tries again.
- `docs/setup.md`: architecture, environment variables, click-by-click Firebase and Vercel setup, invites and tests.

### Changed
- Member market data responses are cached in the member's browser only (`private, max-age=60` for quotes, longer for profiles, calendars and history), not in the shared CDN cache, so a cached copy can never skip the sign-in check. Demo tickers keep the public CDN cache. Tradeoff: each member request reaches Finnhub or Yahoo instead of the CDN; the app's own cache and rate limiter absorb most of it.
- Sign-out always forgets this device's remembered key, and a remembered key for a different account is dropped on sign-in. If a remembered key cannot be used, the unlock screen says "Couldn't use the remembered key on this device; unlock once to remember it again."
- The "changed from another device" message says nothing was overwritten and to reload to merge.
- README, product roadmap, agent-team guide and release skill describe v2.0.0: invite-only access, sign-in and privacy model, self-hosting. A MAJOR version can also be an owner-chosen product launch.
- The Signals empty state no longer tells you to click Refresh Signals first.

### Fixed
- Adding or removing a passkey could overwrite newer vault data saved during the biometric prompt. It now waits for any in-flight save, then changes only the `passkeys` list of the latest vault.
- Sign out with "forget" also clears the unsaved Quick entry draft.
- The Earnings error banner and Retry stay visible when a tab reopen skips still-failed tickers; both banners list only failed tickers still held.

### Security
- Members-only API token check: RS256 signature, issuer, audience and expiry are verified against Google's public keys, then `members/{uid}` is read through Firestore's REST API with the same token, so no service-account secret is needed. Membership is cached for 10 minutes (1 minute for a refusal), capped at 500 entries.
- Hardening: an unknown token `kid` refetches Google's keys once (at most once a minute); Firestore 403 counts as "not a member" only for `PERMISSION_DENIED` (other 403s give 502); token subjects over 128 characters are refused; signed-out calendar requests use a fixed window so varying `from`/`to` cannot bypass the cache; `api/` has its own demo ticker list (a test keeps it equal to `src/data/seed.ts`), so it no longer imports from `src/`.
- Invitation codes are stored only as SHA-256 hashes and redeemed by the rules in one batched write; rules tests cover forgery attempts (reuse, wrong uid, burning another code, extra fields).

## [1.2.0] - 2026-12-16

### Added
- Live prices, company names, 52-week highs and earnings data load with no setup: a new `/api/finnhub` function calls Finnhub with the site's `FINNHUB_API_KEY` (server-only), allows only the endpoints the app uses, checks tickers and dates, and caches at the edge (quotes 1 minute, everything else 6 hours).
- Prices load automatically when holdings exist and quotes are missing or older than 15 minutes (app open, Explore demo, import), and the Earnings tab loads stale dates and EPS when opened. The Refresh buttons stay.

### Changed
- The Finnhub key prompt now appears only when the site has no key of its own (a self-hosted copy or local `npm run dev`); then the app calls Finnhub directly with your own key as before.
- README and the key dialog say ticker symbols go through this site's server.
- Only major versions (2.0.0 and up) get a GitHub tag; the README shows the current version and links here.

### Fixed
- The header no longer flips to "Add quotes key" when a platform page (not JSON) comes back during the Earnings burst; the site-key check only switches to the own-key flow before any good answer or on the explicit no-site-key reply.
- A site with a key could show "Add quotes key" and block Earnings: now only the function's explicit 503 `no-site-key` (or a missing function in local dev) switches to the own-key flow; any other JSON answer from `/api/finnhub` no longer does.
- A keyless site no longer caches "no earnings date" for a ticker before a key is added.
- Quote and earnings refreshes ignore a second request while one is already running.
- The 11 existing lint errors (holdings table sort icon, position edit pre-fill, import checkbox toggle, watchlist bucket removal, asset-type labels moved out of SignalsPanel), so `npm run lint` passes.

## [1.1.0] - 2026-12-15

### Added
- "Explore a demo portfolio" button on the first screen loads the fictional holdings (2 accounts, 8 positions) so new users can see the dashboard first. A banner marks the demo, and "Clear demo and add my own" removes only demo holdings and their decision-board picks.
- Holdings table rows can be dragged into the Add, Dip-Buy, Hold and Exit Watch columns of the decision board; empty columns now say "Drag a holding here, or use ◈ in the table".
- Three-agent development framework: Poppy (planner), Ivy (implementer) and Rose (tester and
  reviewer), defined in `.claude/agents/` and described in `docs/agent-team.md`.
- This changelog.
- Ideas inbox in `docs/ideas.md`, triaged by Poppy at each stand-up.
- Product goal, target user, principles and roadmap in `docs/product.md`; Poppy plans against it.
- Team skills in `.claude/skills/`: `iteration-plan`, `review-report`, `concise-code`, `release`.
- Model and effort settings per agent, and a daily stand-up loop in `docs/agent-team.md`.

### Changed
- Live site: [papergains-ai.vercel.app](https://papergains-ai.vercel.app).
- `DESIGN.md` and `PROGRESS.md` moved to `docs/v1-design.md` and `docs/v1-progress-log.md` as historical references.
- README no longer links to the v1 site or repo; run locally or deploy your own copy.
- `npm run dev` proxies `/api` only when `API_PROXY_TARGET` is set.

## [1.0.0] - 2026-12-14

Starting point: a single-commit copy of Paper Gains v1, the last version built without the agent team.

### Added
- Holdings dashboard with "All Accounts" view, sector concentration and P&L.
- Fidelity positions CSV import, manual entry and position editing.
- Live quotes through the user's own Finnhub key.
- Earnings tracking: dates, consensus, EPS history and analyst mix.
- Signals and drawdown analytics, and a watchlist.
- Investment profile and a structured prompt for chatting with Claude.
- End-to-end encrypted backup, with optional Firebase cloud sync.
- Fictional demo portfolio for first-time users.

[Unreleased]: https://github.com/yinuo-yin/papergains_ai/commits/main
[5.6.1]: docs/iterations/v5.6.1.md
[5.6.0]: docs/iterations/v5.6.0.md
[5.5.0]: docs/iterations/v5.5.0.md
[5.4.1]: docs/iterations/v5.4.1.md
[5.4.0]: docs/iterations/v5.4.0.md
[5.3.0]: docs/iterations/v5.3.0.md
[5.2.0]: docs/iterations/v5.2.0.md
[5.1.0]: docs/iterations/v5.1.0.md
[5.0.1]: docs/iterations/v5.0.1.md
[5.0.0]: docs/iterations/v5.0.0.md
[4.5.0]: docs/iterations/v4.5.0.md
[4.4.0]: docs/iterations/v4.4.0.md
[4.3.0]: docs/iterations/v4.3.0.md
[4.2.0]: docs/iterations/v4.2.0.md
[4.1.0]: docs/iterations/v4.1.0.md
[4.0.0]: https://github.com/yinuo-yin/papergains_ai/tree/v4.0.0
[3.2.0]: docs/iterations/v3.2.0.md
[3.1.0]: docs/iterations/v3.1.0.md
[3.0.0]: https://github.com/yinuo-yin/papergains_ai/tree/v3.0.0
[2.3.0]: docs/iterations/v2.3.0.md
[2.2.0]: docs/iterations/v2.2.0.md
[2.1.1]: docs/iterations/v2.1.1.md
[2.1.0]: docs/iterations/v2.1.0.md
[2.0.0]: https://github.com/yinuo-yin/papergains_ai/tree/v2.0.0
[1.2.0]: docs/iterations/v1.2.0.md
[1.1.0]: docs/iterations/v1.1.0.md
[1.0.0]: https://github.com/yinuo-yin/papergains_ai/tree/v1.0.0
