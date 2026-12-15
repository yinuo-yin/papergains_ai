# Ideas inbox

Raw ideas from the owner (or the agents), in any state of polish. At each stand-up Poppy reads
this file and any open GitHub issues labelled `idea`, weighs each new idea against
[product.md](product.md), and either proposes it as the next iteration, slots it into the
roadmap, or explains why it should wait. Poppy updates the status column; ideas are never deleted.

Status: `new` → `planned (vX.Y.Z)` / `on roadmap (Now|Next|Later)` / `parked: <reason>` → `done (vX.Y.Z)`

| Date | Idea | Status |
|---|---|---|
| 2026-12-14 | **Rethink cloud sync setup.** The AI version at papergains-ai.vercel.app has no cloud sync yet: it needs its own Firebase project, configured again from scratch. And for each new user, the sign-in + passphrase + recovery-key flow is still a chore. Find a simpler way to sync across devices without weakening end-to-end encryption. (Ease-of-use theme.) | proposed: on roadmap (Next), pending owner OK to edit product.md. Not planned yet: needs the owner's own Firebase project first (the live site has none). Suggested first slice: an owner setup checklist, then a lighter recovery-key flow. |
