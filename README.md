# Paper Gains AI

> **Built by AI agents.** This app is developed by a three-agent team (Poppy plans, Ivy builds, Rose tests and reviews), with a human approving every plan and merge. See [docs/agent-team.md](docs/agent-team.md) and [CHANGELOG.md](CHANGELOG.md).

A private investment dashboard: merge holdings from several brokerages, see sector concentration, P&L and earnings, and turn it all into a structured prompt for talking decisions through with an AI. Your data is encrypted on your device, and sign-in lets it follow you across devices without the server ever being able to read it.

**→ [papergains-ai.vercel.app](https://papergains-ai.vercel.app)**

**Current version: 2.1.1** (2026-12-18) · [What's new](CHANGELOG.md#211---2026-12-18)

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

---

## Getting started (invited member)

1. Open [papergains-ai.vercel.app](https://papergains-ai.vercel.app). Click **Explore a demo portfolio** to look around first if you like.
2. Click **Sign in** (header) and choose your Google account.
3. Enter the invitation code the owner gave you (one use only).
4. Choose a passphrase and save the recovery key shown (you must tick that you saved it). Your data is now encrypted and synced.
5. Click **Import from CSV** (Fidelity positions CSV) or **Add manually**, or use **Record buy/sell** later for a trade. Prices and earnings load by themselves.
6. In **Backup & sync** (bottom of the sidebar) add a **passkey** for one-tap unlock on this device.
7. Fill in your **Investment profile** (sidebar → ◈), then click **Chat with Claude →** to copy a structured prompt and open claude.ai.

**New device:** sign in with the same Google account, then unlock with your passkey, passphrase or recovery key. Your holdings load. Passkeys work on one web address only, so add one per device and address.

## Backing up your data

**Backup & sync → Download encrypted backup** gives a full backup (holdings, profile, watchlist, settings). Backups open with your passphrase, including files made by earlier versions. **⬇ Export** in the Holdings header still downloads a plain CSV of holdings. The backup also includes your **Recent changes** list (trades, edits, removals and CSV import summaries, up to 200 entries); **Undo last change** works for the newest change only and is not kept after a reload or restore.

---

## Self-hosting

You can run your own copy with your own Firebase project and Vercel deployment. The full click-by-click guide, with the environment variable table, is in **[docs/setup.md](docs/setup.md)**. In short:

1. Create a free Firebase project: turn on Google sign-in, create a Firestore database, add a web app.
2. Put your own Firebase uid as `ownerUid()` in `firestore.rules` and publish the rules.
3. In Vercel set `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `FIREBASE_PROJECT_ID` and `FINNHUB_API_KEY` (Production and Preview), then redeploy. `FIREBASE_OWNER_UID` and `VITE_OWNER_UID` are optional. See [.env.example](.env.example).
4. Add your Vercel domain under Firebase Authentication authorized domains, sign in, and create invitation codes in **Backup & sync → Invites**.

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
