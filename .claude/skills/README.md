# Shared skills

Skills the whole team gets automatically. Claude Code loads every `.claude/skills/<name>/SKILL.md`
in this repo, so anything here is available as `/<name>` once you pull. Claude Code only looks one
level deep, so the groups below are listed here instead of as subfolders.

**Manual only** means the skill has `disable-model-invocation: true`. Claude won't start it on
its own, so you type the slash command yourself.

## PRD and planning

| Skill | Use | Manual only | Source |
|---|---|---|---|
| `grill-me` | Interviews you round by round until the plan has no open decisions | yes | Matt Pocock |
| `grilling` | The interview itself. `grill-me` calls it, and Claude may use it when you say "grill" | | Matt Pocock |
| `to-spec` | Turns the conversation into a spec/PRD and files it as a GitHub issue | yes | Matt Pocock |
| `to-tickets` | Splits a spec into small tickets with blocking order, filed as GitHub issues | yes | Matt Pocock |
| `setup-matt-pocock-skills` | One-time setup for `to-spec` and `to-tickets` (issue tracker, domain docs). Run once before them | yes | Matt Pocock |

Suggested flow: `/grill-me` → `/to-spec` → `/to-tickets` → assign tickets.

## Frontend

| Skill | Use | Manual only | Source |
|---|---|---|---|
| `impeccable` | Design, critique, audit, and polish UI. Has subcommands, e.g. `/impeccable audit`, `/impeccable polish` | | Paul Bakaus |
| `make-interfaces-feel-better` | Detail pass: spacing, type, shadows, motion, hit areas, states. `quick` or `full` mode | | Jakub Krehel |
| `emil-design-eng` | Interaction and animation polish: hover/press states, transitions, popovers | | Emil Kowalski |
| `pick-ui-library` | Picks a library for a UI task from Emil's curated list | yes | Emil Kowalski |
| `prototype` | Builds 2–5 genuinely different variants of one UI piece behind a live picker | yes | Emil Kowalski |
| `break-ui` | Stress-tests a screen with worst-case data (long names, huge counts, empty, RTL) | | Emil Kowalski |
| `find-animation-opportunities` | Read-only: where motion would genuinely help, and where it shouldn't go | | Emil Kowalski |
| `choreograph` | Coordinates several elements animating together (stagger, sequence, overlap) | | Emil Kowalski |
| `review-animations` | Strict review of existing motion against Emil's standards | yes | Emil Kowalski |
| `remove-animations` | Removes motion the interface doesn't need | | Emil Kowalski |
| `animation-performance` | Keeps animation inside the frame budget | | Emil Kowalski |
| `learn-taste` | Captures taste rules learned in a session | yes | Emil Kowalski |

`impeccable` runs a launcher (`impeccable/scripts/impeccable`) that downloads its engine binary
from the project's GitHub releases on first use. It checks the binary against the pinned SHA-256
in `engine-checksums.txt` and refuses it if the checksum doesn't match. Claude will ask permission
before running it.

## Backend

| Skill | Use | Manual only | Source |
|---|---|---|---|
| `fastapi` | Official FastAPI conventions: Pydantic, dependencies, SSE streaming, uv/ruff | | FastAPI |
| `tdd` | Red-green loop. Backs up the "failing test first" rule in CLAUDE.md | | Matt Pocock |
| `codebase-design` | Module/interface design vocabulary. `tdd` calls it | | Matt Pocock |

## Verification and slop removal

| Skill | Use | Manual only | Source |
|---|---|---|---|
| `thermo-nuclear-code-quality-review` | Very strict maintainability review of the branch: structure, 1k-line files, special-case branching | yes | Cursor |
| `deslop` | Removes AI code slop from the branch diff: needless comments, defensive try/catch, `any` casts, deep nesting | | Cursor |
| `unslop` | Removes AI patterns from **prose** (PR descriptions, docs, pitch copy). Not for code | yes | Cursor |
| `verify-this` | Checks a specific claim with before/after evidence and returns VERIFIED, NOT VERIFIED, or INCONCLUSIVE | | Cursor |

Suggested before a PR: `/deslop` → `/thermo-nuclear-code-quality-review` → `/pr-ready` → `/unslop` on the PR text.

## Team and debugging

| Skill | Use | Manual only | Source |
|---|---|---|---|
| `handoff` | Writes the session into a handoff doc so a teammate or a fresh session can continue | yes | Matt Pocock |
| `diagnosing-bugs` | Structured loop for hard bugs and performance regressions | | Matt Pocock |

## Sources and updating

All skills are copied unmodified from upstream. Licenses are in `_licenses/`.

| Upstream | Commit | License | Skills |
|---|---|---|---|
| [mattpocock/skills](https://github.com/mattpocock/skills) | `f72828b` | MIT | grill-me, grilling, to-spec, to-tickets, setup-matt-pocock-skills, tdd, codebase-design, handoff, diagnosing-bugs |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) (`.claude/skills/impeccable`) | `2c8eadf` | Apache-2.0 | impeccable |
| [jakubkrehel/make-interfaces-feel-better](https://github.com/jakubkrehel/make-interfaces-feel-better) | `7e2fab5` | MIT | make-interfaces-feel-better |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | `f2a50de` | MIT | emil-design-eng, pick-ui-library, prototype, break-ui, find-animation-opportunities, choreograph, review-animations, remove-animations, animation-performance, learn-taste |
| [fastapi/fastapi](https://github.com/fastapi/fastapi) (`fastapi/.agents/skills/fastapi`) | `0124309` | MIT | fastapi |
| [cursor/plugins](https://github.com/cursor/plugins) (`thermos`, `pstack`, `cursor-team-kit`) | `ab87fbc` | MIT | thermo-nuclear-code-quality-review, unslop, deslop, verify-this |

To update a skill, re-copy its folder from upstream, update the commit hash here, and open a PR.
To add one, read the whole skill first (including any scripts), add it to a group above, and open a PR.
Personal skills that aren't shared belong in `~/.claude/skills/`.
