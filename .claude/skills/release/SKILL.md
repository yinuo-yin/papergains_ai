---
name: release
description: Release an approved iteration as a new version. Use only after the owner says to launch or release a reviewed iteration.
disable-model-invocation: true
---

# Release steps

Only run this when the owner has said to release, and Rose's review verdict is ✅.

1. Confirm the version from the iteration file `docs/iterations/v<version>.md`.
2. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [<version>] - <YYYY-MM-DD>`, add a new
   empty `## [Unreleased]` above it, and add a link at the bottom from `[<version>]` to `docs/iterations/v<version>.md`.
3. Set `"version"` in `package.json` (and the top of `package-lock.json`) to `<version>`.
4. Set the iteration file's status to `released`.
5. In `README.md`, update the "Current version" line to `<version>`, the release date, and the
   "What's new" link to that version's changelog heading. No git tags or GitHub releases,
   except for a MAJOR version (2.0.0, 3.0.0): then give the owner a GitHub "new release" link
   with the tag `v<version>` filled in, since agents cannot create tags.
6. Commit as `Release v<version>`, then merge the iteration branch into `main` and push `main`.
7. Delete the merged iteration branch (owner rule). If this session cannot delete branches,
   rely on GitHub's "Automatically delete head branches" setting or ask the owner.
8. Report to the owner: version, one-line summary of what shipped, and the changelog link.
