# CLAUDE.md

Guidance for Claude Code (and humans) working in this repo.

## Project overview

Telethon hackathon, **Track 2 (telecom AI)**. We're building for **T2 (Saudi)**.
Team: Faisal, Ajlan, Nawaf.

- TODO: one-line problem statement
- TODO: target users / demo scenario
- TODO: judging criteria and submission deadline

## Tech stack

The stack is only partly decided. Don't add frameworks or dependencies without agreeing as a team.

| Layer    | Decision                         | Status |
|----------|----------------------------------|--------|
| Backend  | Python, managed with `uv`        | TODO: confirm framework (FastAPI proposed) |
| Frontend | JavaScript/TypeScript, `npm`     | TODO: confirm framework (Next.js proposed) |
| AI / LLM | —                                | TODO: model provider, SDK, any data sources |
| Lint     | `ruff` (Python), ESLint (JS)     | TODO: confirm once scaffolded |
| Tests    | `pytest` (Python), TBD (JS)      | TODO |
| Deploy   | —                                | TODO |

## Folder structure (proposed)

```
backend/     Python API and AI logic
frontend/    Web UI
.claude/     Shared Claude Code settings, slash commands, and skills
```

TODO: update this once the folders are scaffolded.

## Setup

```bash
cp .env.example .env          # then fill in real values. Never commit .env
cd backend && uv sync         # Python deps
cd frontend && npm install    # JS deps
```

## Key commands

| Task               | Backend (`backend/`)                     | Frontend (`frontend/`) |
|--------------------|------------------------------------------|------------------------|
| Install            | `uv sync`                                | `npm install`          |
| Run dev server     | `uv run uvicorn app.main:app --reload` (TODO: confirm entrypoint) | `npm run dev` |
| Test               | `uv run pytest`                          | `npm test` (TODO)      |
| Lint               | `uv run ruff check .`                    | `npm run lint`         |
| Format             | `uv run ruff format .`                   | TODO                   |

## Testing rules

These apply to everyone, including Claude sessions.

1. **Every component has its own unit tests.** A component is a module, service, API route,
   model wrapper, or UI component. Its tests live in a dedicated file:
   - Backend: `backend/tests/test_<module>.py`, mirroring the module path.
   - Frontend: `<Component>.test.ts(x)` next to the component.
2. **Test first.** Before implementing or changing behavior, write the test and run it.
   Confirm it **fails for the expected reason** (an assertion failure, not an import error or typo).
   Then write the code until it passes. For a bug fix, start with a test that reproduces the bug.
3. **Verify with targeted tests.** After changing a component, run that component's tests by path
   and report the exact command and result. Running only the full suite doesn't count.
   ```bash
   uv run pytest backend/tests/test_<module>.py           # one component
   uv run pytest backend/tests/test_<module>.py -k <name> # one test
   npm test -- <path/to/Component.test.tsx>               # one component (frontend)
   ```
4. **Don't weaken tests to make them pass.** Don't delete, skip, or loosen a failing test unless
   the behavior was meant to change, and say so in the PR.
5. **Run the full suite before pushing**, in addition to the targeted runs.

## Coding conventions

- Python: type hints on public functions, `ruff` for lint and formatting.
- JS/TS: follow the ESLint config once it exists. Prefer TypeScript.
- Keep config in environment variables, read in one place (TODO: settings module path).
- Prefer small modules and clear names over comments explaining unclear code.
- TODO: API conventions (route naming, error format) once the backend exists.

## Team workflow

- **Never commit to `main` directly.** Work on a feature branch named `<name>/<short-desc>`
  (e.g. `ajlan/churn-model`, `nawaf/chat-ui`) and open a PR.
- **Small, focused commits** with clear messages that say what changed and why.
- **Before starting work:** `git checkout main && git pull`, then branch. On an existing branch,
  `git fetch origin && git rebase origin/main`.
- **Before pushing:** run the targeted tests for each component you touched, then the full test
  suite and lint (see Testing rules).
- **No secrets in code.** Put them in `.env` (gitignored). When you add a new variable,
  add it to `.env.example` with a placeholder value in the same PR.

Slash commands: `/start-task <name>/<short-desc>` syncs `main` and creates the branch;
`/pr-ready` runs checks and drafts a PR description.

## Shared skills

Team skills live in `.claude/skills/` and load automatically. See `.claude/skills/README.md`
for the groups (PRD, frontend, backend, verification, team) and the suggested order.
Planning starts with `/grill-me`. Before a PR, run `/deslop`, `/thermo-nuclear-code-quality-review`,
and `/pr-ready`.

## Personal overrides

These are gitignored, so each person can keep their own:

- `CLAUDE.local.md`: personal notes and preferences for Claude
- `.claude/settings.local.json`: personal permission overrides
