---
name: review-report
description: Format for Rose's review of an iteration branch. Use when Rose reports test and review results, or when anyone summarizes a review for the owner.
---

# Review report format

Append this to the bottom of the iteration file `docs/iterations/v<version>.md`.
Lead with the verdict. Keep it short enough to read in a minute.

```markdown
## Review (<date>)

**Verdict:** ✅ ready to release | ❌ needs fixes

| Done when | Result | How checked |
|---|---|---|
| <criterion from the plan> | ✅ / ❌ | test name, or browser check |

**Checks:** tests <passed>/<total> · lint ✅/❌ · build ✅/❌

### Findings
1. **High:** <what is wrong, where (file:line), and how to reproduce>
2. **Medium:** ...
3. **Low:** ...
(Write "None" if there are none. Leave out style nitpicks unless they hurt readability.)

### Suggested next steps
1. <most valuable idea or fix, one line>
2. ...
3. ...
```

Rules:
- Severity: High = wrong numbers, data loss, privacy or security problem, or a broken feature.
  Medium = something works but is confusing or fragile. Low = polish.
- Every finding says how to see it. No vague findings.
- At most 3 next steps; Poppy picks from them.
