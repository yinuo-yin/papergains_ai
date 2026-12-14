---
name: release
description: Release an approved iteration as a new version. Use only after the owner says to launch or release a reviewed iteration.
disable-model-invocation: true
---

# Release steps

Only run this when the owner has said to release, and Rose's review verdict is ✅.

1. Confirm the version from the iteration file `docs/iterations/v<version>.md`.
2. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [<version>] - <YYYY-MM-DD>`, add a new
   empty `## [Unreleased]` above it, and update the comparison links at the bottom.
3. Set `"version"` in `package.json` (and the top of `package-lock.json`) to `<version>`.
4. Set the iteration file's status to `released`.
5. Commit as `Release v<version>`, merge the iteration branch into `main`, and tag `v<version>`.
6. Push `main` and the tag.
7. Report to the owner: version, one-line summary of what shipped, and the changelog link.
