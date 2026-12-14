---
name: iteration-plan
description: Format for an iteration plan in docs/iterations/. Use when Poppy writes or revises a plan, or when anyone summarizes the next proposed step for the owner.
---

# Iteration plan format

Write the plan to `docs/iterations/v<version>.md`. Keep it under one screen (about 40 lines).
The owner reads it on a phone, so use plain words and no code.

```markdown
# v<version>: <short title>

**Status:** awaiting owner approval | approved | in progress | in review | released
**Type:** feature (MINOR) | fix (PATCH) | breaking (MAJOR)
**Roadmap:** <Now / Next / Later> · <roadmap item from docs/product.md>

## Goal
One or two sentences, in terms of what the user can do afterwards.

## Why now
One or two bullets: which part of the edge or target user this serves (see docs/product.md),
and what in Rose's last review or the owner's notes led here.

## Scope
- In: ...
- Out: ...

## Done when
- [ ] A checkable statement Rose can verify in the browser or with a test
- [ ] ... (3 to 6 items)

## Notes for Ivy
Files likely touched, risks, and anything to avoid. Optional.
```

Rules:
- One iteration = one feature, or a few related fixes.
- Every plan names the roadmap item it advances. If none fits, say so and propose a roadmap change.
- Pick the version with SemVer, as in docs/agent-team.md.
- When revising after owner feedback, edit the same file and add a line at the bottom:
  `Revised <date>: <what changed>`.
