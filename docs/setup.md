# Setup: running your own Paper Gains AI

This is for the site owner (or anyone self-hosting). Members of an existing site only need the
[README](../README.md).

## Architecture

- **Frontend:** a Vite + React single-page app. Holdings live in the browser; sync data is
  encrypted there before it leaves the device (`src/crypto/`, `src/vault/`).
- **Vercel functions** (`api/`): `api/finnhub.ts` (quotes, profiles, earnings), `api/history.ts`
  (price history) and `api/_auth.ts` (checks the caller's Firebase ID token and membership).
  The Finnhub key stays on the server.
- **Firebase Auth** (Google sign-in, identity only) and **Firestore**, with three collections:
  - `vaults/{uid}`: one encrypted envelope per member (ciphertext only).
  - `members/{uid}`: who may use the app, created by redeeming an invite.
  - `invites/{hash}`: SHA-256 of an invitation code, never the code itself.
- **`firestore.rules`** is the access control: invite checks, membership, and "you can only touch
  your own vault". The vault is ciphertext, so even a rules mistake exposes scrambled data.
- Passphrase, recovery key and passkey each wrap the same data key; none of them, nor the data
  key, is sent anywhere.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables, then **redeploy** (only new
builds see changes). `VITE_*` values are baked into the browser bundle at build time and are public
by design. See [.env.example](../.env.example).

| Variable | Needed? | Where | Notes |
|---|---|---|---|
| `VITE_FIREBASE_API_KEY` | for sync | Production + Preview, browser | From the Firebase web app config |
| `VITE_FIREBASE_AUTH_DOMAIN` | for sync | Production + Preview, browser | e.g. `your-project.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | for sync | Production + Preview, browser | |
| `VITE_FIREBASE_APP_ID` | for sync | Production + Preview, browser | |
| `VITE_OWNER_UID` | optional | Production + Preview, browser | Your Firebase uid; a shortcut so the app knows you are the owner. Without it the app tries an owner-only read. If it is wrong, the Invites section will not show |
| `FIREBASE_PROJECT_ID` | for members-only market data | Production + Preview, **server-only** | Same value as `VITE_FIREBASE_PROJECT_ID`. Unset means `/api/*` stays open to anyone |
| `FIREBASE_OWNER_UID` | optional | Production + Preview, **server-only** | Saves a Firestore call for the owner, who has no `members` doc |
| `FINNHUB_API_KEY` | for keyless data | Production + Preview, **server-only** | Free key from [finnhub.io](https://finnhub.io/dashboard). No `VITE_` prefix, never mark public. Unset: each user pastes their own key |
| `GEMINI_API_KEY` | for the investment buddy | Production + Preview, **server-only** | Free key from [Google AI Studio](https://aistudio.google.com/apikey). No `VITE_` prefix, never mark public. Unset: the buddy says it is unavailable. Needs `FIREBASE_PROJECT_ID` too: with that unset the buddy stays closed to everyone |
| `GEMINI_MODEL` | optional | Production + Preview, **server-only** | Defaults to `gemini-3.8-flash`. Set it if Google retires or renames the model |
| `GEMINI_FALLBACK_MODELS` | optional | Production + Preview, **server-only** | Comma-separated, tried in order when a model is busy (Google 5xx), takes over 9 seconds, or doesn't exist. Defaults to `gemini-3.6-flash,gemini-3.5-flash-lite,gemini-3.1-flash-lite` |

## Firebase setup (click by click)

Names match the current Firebase console; they move around now and then.

1. Open [console.firebase.google.com](https://console.firebase.google.com/) and create a project
   (free Spark plan, no card). Turn Google Analytics off.
2. **Security → Authentication → Sign-in method → Google**: enable it and pick a support email.
3. **Authentication → Settings → Authorized domains**: add your live domain (for example
   `your-app.vercel.app`). Wildcards are not allowed, so each preview address you want to sign in on
   must be added by hand.
4. **Databases & Storage → Firestore → Create database**: choose **production mode** and a region
   near you.
5. Set the owner in `firestore.rules` (next section), then in Firestore open the **Rules** tab, paste
   the file and **Publish**. Or use `firebase deploy --only firestore:rules`.
6. Click the **gear → Project settings → Your apps → web `</>`**: register a web app, then copy the
   four config values into the `VITE_FIREBASE_*` variables above (and the project id into
   `FIREBASE_PROJECT_ID`). Redeploy.

## Owner uid in firestore.rules

Sign in once on your deployed site, then copy your uid from
Authentication → Users. Put it in `firestore.rules`:

```
function ownerUid() { return 'your-uid-here'; }
```

then publish the rules again. The uid is an identifier, not a secret. Only this uid can create and
read invites and list members. Until you do, nobody can join.

## Invites: create and revoke

Signed in as the owner, open **Backup and sync → Invites**.

- **Create invitation code**: optionally label it (for example the person's name), click Create invitation code, and copy the
  12-character code now. It is shown once; only its hash is stored. Send it over a private channel.
- **Seats**: "3 of 5 seats used" counts you, members and open codes. The cap is enforced by this
  screen, not by the rules.
- **Revoke**: removes an unused code.
- **Remove** (on a member row): deletes their `members` doc, so they lose access to the vault and to market
  data. Their ciphertext stays until they delete it. A removed member cannot reuse their old code.

Members join by signing in with Google and entering the code once.

## Investment buddy (Gemini key)

The buddy (`/api/chat`) needs `GEMINI_API_KEY` and a member check, so set `FIREBASE_PROJECT_ID` as well.

1. In [Google AI Studio](https://aistudio.google.com/apikey) create the key **in a project that has no billing account**. A key in a project without billing can never be charged: when the free quota runs out Google refuses requests and the buddy shows "resting".
2. Add it in Vercel as `GEMINI_API_KEY` for Production and Preview (server-only, no `VITE_` prefix), optionally `GEMINI_MODEL`, then redeploy.
3. Per member the server allows 20 questions an hour, 60 a day and one at a time. These counts live in each server instance's memory, so they are best-effort; Google's own free quota is the hard limit.
4. Free-tier chats may be kept and read by Google, which the in-app notice tells members. Check that Google's free tier is offered in your region and fits your use.

## Running tests

```bash
npm test             # unit tests (emulator tests are skipped here)
npm run lint
npm run build
npm run test:rules   # firestore.rules + cloud vault against the Firebase emulator
```

`test:rules` needs Java. It runs `firebase-tools@14` through `npx`, which works with Java 21.
`npm run dev` has no Vercel functions: use `API_PROXY_TARGET=https://your-deployment.example npm run dev`
or `npx vercel dev`.

## Notes and gotchas

- **Previews need their own setup.** A preview address must be added to Firebase authorized domains
  by hand, and the env vars must be set for **Preview** as well as Production. Vercel's own login
  page on a protected preview can look like an API failure; check with `curl -i` first.
- **Passkeys are per web address.** A passkey made on the live site does not work on a preview
  address or a different domain. Passphrase and recovery key work everywhere.
- **Recent changes** is saved under the vault key `pg:me:activity` (tickers and share counts, so it
  is encrypted with the rest of your data and never put in a cache key or URL). It holds up to 200
  entries and is replaced as a whole when a backup is restored. Backup `schema` stays 1: older
  backups open without it, and older app versions ignore it. The undo snapshot is kept in memory only.
- **Account aliases** are saved under the vault key `pg:me:account-aliases` (old account name to new
  name, names only). It lets a re-import of a file with the old name pre-fill the renamed account.
  Backup `schema` stays 1: older backups open without it, and older app versions ignore it.
- Redeploy after changing any env var.
- Never commit `.env` files, API keys or real brokerage data.
