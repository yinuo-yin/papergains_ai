# How Paper Gains AI is built: a three-agent team

Paper Gains AI is developed by a team of AI agents. A human (the project owner) designs how
the agents work together, approves each plan, and merges every change. The agents do the
planning, the coding and the testing.

The app started as a copy of Paper Gains v1 (see [CHANGELOG.md](../CHANGELOG.md), version 1.0.0).
Every change since then has gone through the loop below.

## The team

| Agent | Role | Writes | Never does |
|---|---|---|---|
| **Poppy** (planner) | Reads Rose's last review and the open issues, picks the next feature or fix, and writes the iteration plan with acceptance criteria and the version number it will ship as. | `docs/iterations/<version>.md` | Writes app code |
| **Ivy** (implementer) | Builds exactly what the approved plan says, on its own branch, and adds the entries to the `Unreleased` section of the changelog. | `src/`, `api/`, tests she needs, `CHANGELOG.md` | Changes the plan's scope on her own |
| **Rose** (tester and reviewer) | Writes and runs unit tests, checks the app works in the browser, reviews Ivy's change against the plan, and recommends what to do next. | `*.test.ts`, a review section in the iteration file | Fixes app code herself |
| **Owner** (human) | Approves each plan, reads Rose's review, merges, and tags releases. | Decisions | |

Agent definitions live in [`.claude/agents/`](../.claude/agents/): `poppy.md`, `ivy.md`, `rose.md`.

## The workflow

```mermaid
flowchart TD
    A([Rose's last review<br/>+ owner ideas]) --> P[Poppy plans the iteration<br/>docs/iterations/vX.Y.Z.md]
    P --> H1{Owner approves<br/>the plan?}
    H1 -- revise --> P
    H1 -- yes --> I[Ivy implements on a branch<br/>+ updates CHANGELOG Unreleased]
    I --> R[Rose tests and reviews<br/>unit tests, build, browser check]
    R --> Q{Passes?}
    Q -- "no: findings" --> I
    Q -- yes --> H2{Owner merges<br/>and tags vX.Y.Z}
    H2 --> N[Rose suggests next steps]
    N --> A
```

One trip around the loop is one **iteration**, and it ships as one version.

## Rules every agent follows

- **No real financial data.** Only fictional or shuffled sample data goes in the repo. Never commit
  `.env` files, API keys, or brokerage CSVs.
- **Small iterations.** One feature or a small group of related fixes per iteration.
- **Nothing reaches `main` without the owner.** Agents work on branches; the owner merges.
- **Tests must pass** (`npm test`, `npm run lint`, `npm run build`) before Rose signs off.
- **Every user-visible change goes in the changelog.**

## Versions

The project uses [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`.

| Change | Example | Means |
|---|---|---|
| PATCH | 1.1.0 → 1.1.1 | Bug fixes only, nothing new to learn |
| MINOR | 1.1.x → 1.2.0 | An iteration that adds features; old data still works |
| MAJOR | 1.x → 2.0.0 | Breaks saved data, backups, or CSV imports, so users must re-import or migrate |

## How to run the team

The agents are [Claude Code subagents](https://code.claude.com/docs/en/sub-agents). Open this
repo in Claude Code (terminal, desktop app, or the VS Code extension) and ask for one by name,
for example "Use Poppy to plan the next iteration" or "Have Rose review the current branch".
