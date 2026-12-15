# Ideas inbox

Raw ideas from the owner (or the agents), in any state of polish. At each stand-up Poppy reads
this file and any open GitHub issues labelled `idea`, weighs each new idea against
[product.md](product.md), and either proposes it as the next iteration, slots it into the
roadmap, or explains why it should wait. Poppy updates the status column; ideas are never deleted.

Status: `new` → `planned (vX.Y.Z)` / `on roadmap (Now|Next|Later)` / `parked: <reason>` → `done (vX.Y.Z)`

| Date | Idea | Status |
|---|---|---|
| 2026-12-14 | **Rethink cloud sync setup.** The AI version at papergains-ai.vercel.app has no cloud sync yet: it needs its own Firebase project, configured again from scratch. And for each new user, the sign-in + passphrase + recovery-key flow is still a chore. Find a simpler way to sync across devices without weakening end-to-end encryption. (Ease-of-use theme.) | on roadmap (Next), owner agreed 2026-12-15. Poppy's recommended approach: the app hosts sync itself (one Firebase project set up once by the owner, shared by all users), so a user only taps "Sign in with Google". The encryption key comes from a passkey (WebAuthn PRF) that the phone or laptop already syncs, so there is no passphrase to type; the recovery key stays as a one-time backup. Data is still encrypted on the device, so the server only ever holds ciphertext. Slices: (1) hosted sign-in + encrypted sync on the live site, (2) passkey unlock, (3) guided "add another device". |
