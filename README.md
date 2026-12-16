# Paper Gains AI

> **Built by AI agents.** This app is developed by a three-agent team (Poppy plans, Ivy builds, Rose tests and reviews), with a human approving every plan and merge. See [docs/agent-team.md](docs/agent-team.md) and [CHANGELOG.md](CHANGELOG.md).

A personal investment dashboard for tracking portfolio holdings, sector concentration, and P&L. Runs entirely in your browser — no server, no account, no data ever leaves your machine.

**→ [papergains-ai.vercel.app](https://papergains-ai.vercel.app)**

**Current version: 1.1.0** (2026-12-15) · [What's new](CHANGELOG.md#110---2026-12-15)

---

## Privacy

All your data (holdings, profile, and your Finnhub key if you add one) lives in your own browser's `localStorage`. Vercel hosts the app code — it never sees your portfolio data.

**Backup and sync are end-to-end encrypted.** **Backup & sync** (bottom of the sidebar) can download an encrypted backup file, or (if cloud sync is enabled) keep an encrypted copy in the cloud so you can use other devices. Everything is encrypted in your browser with a passphrase only you know before it leaves your device. The site owner, Google/Firebase, or anyone who breaks into the database sees only scrambled data. Each person who signs in gets their own private vault.

Keep your recovery key safe: if you forget both your passphrase and your recovery key, nobody can recover the cloud copy.

The only other external calls are market-data requests. On the live site they go to this site's server functions (`/api/finnhub` for prices and earnings, `/api/history` for price history), which call Finnhub and Yahoo Finance for you. Only ticker symbols are sent, never your quantities, costs or accounts. The site's Finnhub key stays on the server. On a self-hosted copy without `FINNHUB_API_KEY` set, the app asks for your own Finnhub key and calls Finnhub directly from your browser (ticker symbols only).

> **Shared machine note:** if two people share the same browser profile on the same computer, they share localStorage. Use separate browser profiles in that case.

---

## Getting started

1. Open [papergains-ai.vercel.app](https://papergains-ai.vercel.app)
2. Click **Import from CSV** (Fidelity positions CSV) or **Add manually**
3. Click **↻ Refresh** for live prices and open the Earnings tab for earnings dates and EPS. No key or sign-up needed on the live site
4. Fill in your **Investment profile** (sidebar → ◈) for personalized Claude prompts
5. Click **Chat with Claude →** to copy a structured prompt and open claude.ai

### Self-hosting: Finnhub key

The live site uses its own Finnhub key. For your own deployment, either set `FINNHUB_API_KEY` in Vercel (Production and Preview, not marked public; see `.env.example`; redeploy after adding it, since only new builds see it) so everyone gets data with no setup, or leave it unset and each user adds their own free key:

1. Sign up at [finnhub.io/dashboard](https://finnhub.io/dashboard) — no credit card required
2. Copy the API key shown at the top
3. In the app, click **↻ Refresh** and paste it when prompted (this prompt only appears when the site has no key of its own)

Local `npm run dev` has no server functions. Set `API_PROXY_TARGET` to a deployment to use its data, or paste your own key.

---

## Backing up your data

Use **Backup & sync → Download encrypted backup** (bottom of the sidebar) for a full backup (holdings, profile, watchlist, settings, Finnhub key). On a new browser, use **Restore from cloud** on the start page, or its "restore from a backup file" link. **⬇ Export** in the Holdings header still downloads a plain CSV of holdings.

### Enabling cloud sync (site owner, one time)

1. In the [Firebase console](https://console.firebase.google.com/), create a free project (Spark plan, no card). Add a **Web app**, and turn on **Authentication → Google**.
2. Create a **Firestore** database and paste the contents of `firestore.rules` into **Firestore → Rules → Publish**.
3. In **Authentication → Settings → Authorized domains**, add your Vercel domain.
4. Copy the web app's config into Vercel environment variables (see `.env.example`) and redeploy.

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
npm test   # run tests
```

`npm run dev` has no serverless functions, so price history (`/api/history`) only works there if you point it at a deployment of your own: `API_PROXY_TARGET=https://your-deployment.example npm run dev`. Or run `npx vercel dev` instead.

```bash
npm run test:rules   # security rules + cloud vault against the Firebase emulator (needs Java)
```

**Tech stack:** React 19 + Vite + TypeScript · Tailwind CSS · Recharts · Vitest · localStorage + optional Firebase (end-to-end encrypted)
