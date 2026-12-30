# Paper Gains AI

> **Built by AI agents.** This app is developed by a three-agent team (Poppy plans, Ivy builds, Rose tests and reviews), with a human approving every plan and merge. See [docs/agent-team.md](docs/agent-team.md) and [CHANGELOG.md](CHANGELOG.md).

A private investment dashboard: merge holdings from several brokerages, check for too much in one place, follow P&L and earnings in plain words, and turn it all into a structured prompt for talking decisions through with an AI. Your data is encrypted on your device, and sign-in lets it follow you across devices without the server ever being able to read it.

**→ [papergains-ai.vercel.app](https://papergains-ai.vercel.app)**

**Current version: 5.6.1** (2026-12-30) · [What's new](CHANGELOG.md#561---2026-12-30)

---

## Access: invite-only

- **The demo is open to anyone with the link.** Explore a fictional portfolio, with live prices for the demo's own tickers, no sign-in needed.
- **Your own data needs an invitation.** Signing in and live market data for your own holdings are for invited members only (at most 5 people). The site owner gives you a one-time invitation code; without one, sign-in ends at "ask the owner for an invitation".
- Without signing in you can still use the app locally in your browser, with encrypted backup files.

## Sign-in and privacy model

- **Google is used for identity only.** It tells the site who you are. It never sees your portfolio.
- **Your data is encrypted on your device** with a key that only you can unlock: a passphrase, a passkey (one fingerprint or face check, on browsers that support it) or the one-time recovery key.
- **The server holds ciphertext only.** The site owner, Google/Firebase, or anyone who breaks into the database sees scrambled data. Each member has their own vault, and the database rules stop members from even downloading each other's ciphertext.
- **If you lose every way in** (passphrase, passkey and recovery key), nobody can recover the cloud copy. Keep the recovery key somewhere safe.
- **Market data** for members goes through this site's server functions (`/api/finnhub` for prices and earnings, `/api/history` for price history), authorised by your sign-in (the "site key"). The server calls Finnhub and Yahoo Finance for you. Only ticker symbols are sent, never quantities, costs or accounts. The Finnhub key stays on the server.
- Local data (holdings, profile) also lives in your browser's `localStorage`. Vercel hosts the app code and never sees your portfolio. If two people share one browser profile they share that data, so use separate profiles.

## Investment buddy (members only)

A chat inside the app that answers questions about your portfolio, such as "Where am I most concentrated?". It is for signed-in, invited members only: signed-out visitors, the demo and non-members never reach it, and a member's questions are limited to 20 an hour and 60 a day, one at a time, so the prepaid AI credit lasts.

- **It goes to Anthropic.** Questions and the summary below are sent through this site's server (`/api/chat`) to Anthropic's Claude (Haiku). Anthropic doesn't use them to train its models and keeps them only for a limited time. You are asked to acknowledge this once per device. The app stores and logs no chat text, and nothing is saved: the chat stays while the app is open, until you press "New chat", reload, lock, sign out or forget the device.
- **What is always sent:** tickers, asset type, each holding's weight and gain/loss as a percentage, sector mix, concentration flags, your Decision Board labels, public market data for held and watched tickers (price, day change, 52-week range, earnings and analyst ratings, as far as loaded), and the questions you type. The shared part of your investment profile is sent only if you tick the box.
- **Share amounts and account names** (on by default, switch it off under the chat): while on, the summary covers every account whatever page is open, and says which page that is. Your account names, the holdings in each account, share counts, market values, cost per share, total gain/loss, totals and cash, and what your profile says about each account also go to Anthropic. While off, the summary is your combined holdings in percentages, with accounts only as "Account 1", "Account 2" in profile text you choose to share: no account names, dollar amounts or share counts. Switching it off starts a new chat, so earlier answers are not sent again. The choice is kept on this device only.
- **Never sent:** your name, email or sign-in ID, your activity log, your watch notes, or account numbers (runs of 3 or more digits in an account's name are masked; plan types such as 401k are kept). Please do not type those into your questions either. "What the buddy sees" shows the summary sent with your question.
- **Lookups:** with `FINNHUB_API_KEY` set, the buddy can look up a stock's public figures through this site's server. Only the ticker goes to Finnhub.
- It is not financial advice. It gives a lean with reasons and risks; you make the call.

## Ideas for your cash (members only)

**Analytics → Ideas** shows the cash in each account and which sectors are thin (under 5%) or crowded (40% or more), worked out in your browser. Signed-in, invited members also get 3 to 5 companies or broad funds to research, picked by Anthropic's Claude from a fixed list, through `/api/ideas`. They are ideas, not financial advice.

- **Scorecard:** with `FINNHUB_API_KEY` set, the server grades companies on growth, profitability, debt (not for Financials) and value against the sector peers on the list, and Claude picks from the top scorers (for "Best fit", in your two thinnest sectors). The grades are worked out in code, not by the AI. Funds have no scorecard.
- **What could go wrong:** a second request to Claude argues against each pick. It is sent only the picks, their public figures and grades, and the language.

- **What is sent:** cash and sector percentages, held tickers with their percentages, the candidate list with its public figures and grades, and the sector you ask for. Profile text only if you tick the box. Never dollar amounts, share counts or account names. Nothing is sent until you accept the notice.
- Ideas follow the account selected in the side menu, or all accounts; a switch on the Ideas view changes between them.
- For all accounts, a new set is asked for when you first open Ideas each day or after your holdings change. For one account, only when you press the button. Up to 5 a day per member. The last set for each stays in your browser only.

## How past ideas did

At the top of **Analytics → Ideas**, every company or fund the Ideas list has shown you is compared with VOO since the day you first saw it: price then, price now, and ahead or behind in points.

- Recorded automatically: ticker, name, sector, company or fund, and the date shown (New York). No AI text, account or amount, and nothing from sample data. It syncs in your encrypted vault and is never sent to the AI.
- Sets still saved on a device are added the first time Ideas is opened there; older ones are gone.
- Prices are split-adjusted daily closes, updated once a day. Dividends are left out, so dividend and bond funds look worse than they did. A few weeks is mostly luck, and these are not trades you made.

## Playground (pretend money)

The **Playground** page lets you try buying and selling without real money, and see how it does against putting the same cash in VOO.

- Start with all the cash across your accounts or a share of it (with no cash, type an amount). There are no holdings at the start, and it only moves forward: no backtests or past-dated trades.
- Trade by dollars or shares at the latest price. **Try in playground** on an idea card or under a buddy answer fills in the ticker.
- Each line is tagged From Ideas, From buddy or Your own pick, with the gain or loss for each.
- Stock splits are applied. Dividends, fees and taxes are left out of both the playground and the VOO line.
- It never changes your real holdings and is never sent to the AI. Price lookups send only tickers. It is synced in your encrypted vault and removed by **Clear all data**. With sample data only, it works but is not saved.

## Screenshot import (members only, opt-in)

**From a screenshot (Robinhood, Fidelity and others)**, the first choice in the import window, reads your holdings from a picture of your brokerage's table, into an existing or a new account. Crypto is not imported; cash lines are offered as the account's new cash total (a ticked box you can clear; buying power, which can include margin, starts unticked). You are asked once per device before first use.

- **The picture goes to Anthropic's Claude**, through this site's server (`/api/import-screenshot`). Claude sees everything in it, **including share counts and dollar amounts**, so crop out account numbers and names first.
- The app stores and logs neither the picture nor the reply. Nothing is saved until you check the rows and press **Save**, and holdings missing from the picture are never deleted.
- Up to 10 screenshots a day per member.

## Help with your investment profile (members only, opt-in)

**Help me fill this out** in the profile window asks four short questions and drafts the profile boxes from your answers, through `/api/profile-draft`.

- **Only your typed answers go to Anthropic's Claude.** Nothing about your holdings, amounts, accounts or who you are. Answers with a "$" or 6 or more digits in a row are not sent. You agree once per device first.
- The draft is editable and changes nothing until you press **Save**. The app stores and logs neither the answers nor the reply.
- Up to 5 drafts a day per member.

---

## Getting started (invited member)

1. Open [papergains-ai.vercel.app](https://papergains-ai.vercel.app). Click **Explore a demo portfolio** to look around first if you like.
2. Click **Sign in** (top of the page) and choose your Google account.
3. Enter the invitation code the owner gave you (one use only).
4. Choose a passphrase and save the recovery key shown (you must tick that you saved it). Your data is now encrypted and synced.
5. Click **Import screenshot or CSV** (a screenshot from Robinhood or another brokerage, or a Fidelity positions CSV) or **Add manually**, or use **Record buy/sell** later for a trade, on the day it happened (today unless you change it). Prices and earnings load by themselves.
6. In **Backup and sync** (bottom of the left menu) add a **passkey** for one-tap unlock on this device.
7. Fill in your **Investment profile** (left menu; tap the ready-made choices or type your own), then open **Buddy** to ask questions about your portfolio (see below), or press **Ask** on a stock or ETF holding to start with an editable question about that ticker (nothing is sent until you press Send), or **Copy prompt for your own AI** to take a structured prompt to the AI of your choice.

**New device:** sign in with the same Google account, then unlock with your passkey, passphrase or recovery key. Your holdings load. Passkeys work on one web address only, so add one per device and address.

## Finding your way around

- **Left menu:** Portfolio, Earnings, Analytics, Playground and your accounts. Collapse it to icons with the button at the top.
- **Side panel:** the decision board and the buddy share a panel beside your holdings. Mark a holding with the **Decision** menu on its row, or drag the row onto the board.
- **Show less:** click a section's title to collapse it, or use **Customize** to hide it. Your choices are remembered on that device only.
- **Settings** (left menu): the name shown in the menu, Export and Clear all data.

## Backing up your data

**Backup and sync → Download encrypted backup** gives a full backup (holdings, profile, watchlist, settings). Backups open with your passphrase, including files made by earlier versions. **Export** in the Holdings header, or in **Settings**, downloads a plain CSV of holdings. The backup also includes your **Recent changes** list (trades, edits, removals and CSV import summaries, up to 200 entries); **Undo last change** works for the newest change only and is not kept after a reload or restore. Tap an entry's date there to correct it; the list keeps the order you entered things.

---

## Self-hosting

You can run your own copy with your own Firebase project and Vercel deployment. The full click-by-click guide, with the environment variable table, is in **[docs/setup.md](docs/setup.md)**. In short:

1. Create a free Firebase project: turn on Google sign-in, create a Firestore database, add a web app.
2. Put your own Firebase uid as `ownerUid()` in `firestore.rules` and publish the rules.
3. In Vercel set `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `FIREBASE_PROJECT_ID`, `FINNHUB_API_KEY` and, for the investment buddy, `ANTHROPIC_API_KEY` (Production and Preview), then redeploy. `FIREBASE_OWNER_UID` and `VITE_OWNER_UID` are optional. See [.env.example](.env.example).
4. Add your Vercel domain under Firebase Authentication authorized domains, sign in, and create invitation codes in **Backup and sync → Invites**.

Without the Firebase variables the app still works locally with encrypted backup files. Without `FINNHUB_API_KEY` each user pastes their own free [Finnhub](https://finnhub.io/dashboard) key and the browser calls Finnhub directly (ticker symbols only).

---

## Running locally (for developers)

```bash
git clone https://github.com/yinuo-yin/papergains_ai.git
cd papergains_ai
npm install
npx vite build && npm run preview
# open http://localhost:4173
```

```bash
npm test             # unit tests
npm run test:rules   # security rules + cloud vault against the Firebase emulator (needs Java)
```

`npm run dev` has no serverless functions, so market data only works there if you point it at a deployment of your own: `API_PROXY_TARGET=https://your-deployment.example npm run dev`. Or run `npx vercel dev` instead. More in [docs/setup.md](docs/setup.md).

**Tech stack:** React 19 + Vite + TypeScript · Tailwind CSS · Recharts · Vitest · Vercel functions · Firebase Auth + Firestore (end-to-end encrypted)
