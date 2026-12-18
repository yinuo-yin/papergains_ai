# How Paper Gains AI is built: a three-agent team

Paper Gains AI is developed by a team of AI agents. A human (the project owner) designs how
the agents work together, approves each plan, and merges every change. The agents do the
planning, the coding and the testing.

The app started as a copy of Paper Gains v1 (see [CHANGELOG.md](../CHANGELOG.md), version 1.0.0).
Every change since then has gone through the loop below.

## The team

| Agent | Role | Writes | Never does |
|---|---|---|---|
| **Poppy** (technical PM) | Owns the product goal and roadmap in [product.md](product.md). Reads Rose's last review and the open issues, picks the next feature or fix, and writes the iteration plan with acceptance criteria and the version number it will ship as. | `docs/iterations/<version>.md` | Writes app code |
| **Ivy** (implementer) | Builds exactly what the approved plan says, on its own branch, and adds the entries to the `Unreleased` section of the changelog. | `src/`, `api/`, tests she needs, `CHANGELOG.md` | Changes the plan's scope on her own |
| **Rose** (tester and reviewer) | Writes and runs unit tests, checks the app works in the browser, reviews Ivy's change against the plan, and recommends what to do next. | `*.test.ts`, a review section in the iteration file | Fixes app code herself |
| **Owner** (human) | Approves each plan, reads Rose's review, and says when to launch. | Decisions | |

Agent definitions live in [`.claude/agents/`](../.claude/agents/): `poppy.md`, `ivy.md`, `rose.md`.

### Models and skills

Each agent runs on the cheapest setup that still does the job well.

| Agent | Model | Effort | Skills it follows |
|---|---|---|---|
| Poppy | Sonnet | high | `iteration-plan` |
| Ivy | Sonnet | medium | `concise-code` |
| Rose | Sonnet | medium | `review-report`, `concise-code` |

Opus is used only for an unusually hard iteration, when the owner asks for it.
Skills live in [`.claude/skills/`](../.claude/skills/). The `release` skill runs only when the
owner says to launch a version.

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
    Q -- yes --> H2{Owner says launch<br/>vX.Y.Z}
    H2 --> N[Rose suggests next steps]
    N --> A
```

One trip around the loop is one **iteration**, and it ships as one version.

## Docs

| File | What it is |
|---|---|
| [product.md](product.md) | Vision, target user, principles and roadmap |
| [agent-team.md](agent-team.md) | How the team works (this file) |
| [setup.md](setup.md) | Architecture, environment variables and Firebase/Vercel setup |
| [ideas.md](ideas.md) | Ideas inbox; Poppy triages it at each stand-up |
| `iterations/` | One plan and review per version |
| [v1-design.md](v1-design.md), [v1-progress-log.md](v1-progress-log.md) | Historical v1 spec and build log |

From here on, the agents decide how docs are organized. Poppy proposes any restructuring in an
iteration plan, and the owner approves it like any other change.

## Rules every agent follows

- **No real financial data.** Only fictional or shuffled sample data goes in the repo. Never commit
  `.env` files, API keys, or brokerage CSVs.
- **Small iterations.** One feature or a small group of related fixes per iteration.
- **Nothing reaches `main` without the owner.** Agents work on branches; the owner merges.
- **One fixed preview address.** Every push of the current `iter/vX.Y.Z` branch is also
  pushed to the `preview` branch, so the owner always tests at
  papergains-ai-git-preview-yyin.vercel.app (allowed once in Firebase's authorized domains).
  The `preview` branch is never a PR head, so GitHub's auto-delete leaves it alone.
- **Tests must pass** (`npm test`, `npm run lint`, `npm run build`) before Rose signs off.
- **Every user-visible change goes in the changelog.**

## Versions

The project uses [Semantic Versioning](https://semver.org): `MAJOR.MINOR.PATCH`.

| Change | Example | Means |
|---|---|---|
| PATCH | 1.1.0 → 1.1.1 | Bug fixes only, nothing new to learn |
| MINOR | 1.1.x → 1.2.0 | An iteration that adds features; old data still works |
| MAJOR | 1.x → 2.0.0 | Breaks saved data, backups, or CSV imports, so users must re-import or migrate; or a product launch the owner chooses (2.0.0 was one, with no data break) |

Only MAJOR versions get a git tag (`v2.0.0`). Agents cannot create tags from the cloud, so the
owner publishes the GitHub release from a ready-filled link. After a merge the iteration branch is
deleted (GitHub's auto-delete setting is on).

## The daily loop

The team works on a one-iteration-a-day rhythm, run from the cloud so no computer needs to be on.

```mermaid
sequenceDiagram
    autonumber
    participant O as Owner
    participant P as Poppy
    participant I as Ivy
    participant R as Rose
    Note over O,P: 10 AM daily stand-up
    P->>O: Current version, what changed, proposed next step
    alt Owner says "revise"
        O->>P: Feedback
        P->>O: Revised plan
    end
    O->>P: "Go"
    P->>I: Approved plan
    I->>R: Branch iter/vX.Y.Z ready
    R-->>I: Findings (if any)
    R->>P: Review passed + next-step ideas
    P->>O: "vX.Y.Z is ready. Launch it?"
    alt Owner says "launch"
        O->>P: Release (changelog, version, README, merge)
    else Not yet
        Note over P,R: Continue the next day
    end
```

Usage limits mean one small iteration fits in a day; a bigger one may carry over. A multi-day
iteration stays on one `iter/vX.Y.Z` branch, split into milestones (M0, M1, ...). Each milestone
ends with tests, lint and build passing and a review, and only the whole iteration is released.

## How to run the team by hand

The agents are [Claude Code subagents](https://code.claude.com/docs/en/sub-agents). Open this
repo in Claude Code (terminal, desktop app, or the VS Code extension) and ask for one by name,
for example "Use Poppy to plan the next iteration" or "Have Rose review the current branch".
