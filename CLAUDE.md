# CLAUDE.md

Guidance for Claude Code (and humans) working in this repo.

## Project overview

Telethon hackathon, **Track 2 (telecom AI)**. We're building for **T2 (Saudi)**.
Team: Faisal, Ajlan, Nawaf.

- **Product: CaseRelay** (confidential: don't share outside the team). Soob's support runs on email,
  and a fault at an operator takes days to fix. CaseRelay relays one diagnosed, approved case from the
  customer to whoever owns the fault, so it closes in hours.
- **Users:** Soob customers (chat and voice, AR/EN), Soob's L2 reviewers, operator teams and their
  AI agents (over MCP), and Soob's support lead. Demo: Scenario 5, an eSIM fault at Nova Mobile.
  See `REPORT.md` for the click-path and `PRODUCT.md` for the product truth.
- **Start here:** `REPORT.md` says what exists, how to run it and what's still open.
- **Judging:** two sheets of 100 points. Business: viability ×7, customer value ×5, scalability ×5,
  pitch ×3 (within 6 minutes). Technical: feasibility ×6, innovation ×5, problem fit ×4,
  usefulness ×5. The agreed answers to judges' questions are in `docs/JUDGE-QA.md`.
- TODO: submission deadline

## Tech stack

The stack is only partly decided. Don't add frameworks or dependencies without agreeing as a team.

| Layer    | Decision                         | Status |
|----------|----------------------------------|--------|
| Backend  | Python 3.13, `uv`, FastAPI, Pydantic v2 | Decided (see `backend/PLAN.md`). State in memory, optional `STATE_FILE` |
| Frontend | TypeScript, `npm`, Next.js, Tailwind | Decided. Runs a local engine, or the backend when `NEXT_PUBLIC_CASERELAY_API_URL` is set |
| AI / LLM | Any OpenAI-compatible chat API over `httpx` (default: Groq, `openai/gpt-oss-120b`) | L0 (`backend/app/l0/`) and L1 (`backend/app/l1/`) share the `L0_*` settings. No key = rule-based L0 and rigged L1 |
| Lint     | `ruff` (Python), ESLint + Prettier (JS) | Enforced in CI |
| Types    | `ty` (Python), `tsc --noEmit` (TS) | Enforced in CI |
| Tests    | `pytest` + FastAPI `TestClient` (Python), Vitest (JS) | Decided |
| CI       | GitHub Actions (`.github/workflows/ci.yml`) | See CI section |
| Deploy   | `backend/Dockerfile` (one worker) | Host TODO |

## Folder structure

```
backend/     FastAPI service: app/domain (engine port), app/routes, app/seed, tests/golden
frontend/    Web UI
scripts/     Repo tooling used by CI (with its own tests in scripts/tests/)
.github/     CI workflow, Dependabot, test exemptions
.claude/     Shared Claude Code settings, slash commands, and skills
```

The backend engine is a port of `frontend/src/data/engine.ts`. Content and rules have one source of truth:
regenerate `backend/app/seed/content.json` with `UPDATE_BACKEND_FIXTURES=1 npm test -- contentExport` and
`backend/tests/golden/story.json` with `UPDATE_BACKEND_FIXTURES=1 npm test -- engineStory`. A change to the
TS engine must keep `uv run pytest tests/domain/test_commands.py` (story parity) green.

## Setup

```bash
cp .env.example .env          # then fill in real values. Never commit .env
cd backend && uv sync         # Python deps
cd frontend && npm install    # JS deps
uvx pre-commit install        # once per clone: runs fast checks on every commit
```

## Key commands

| Task               | Backend (`backend/`)                     | Frontend (`frontend/`) |
|--------------------|------------------------------------------|------------------------|
| Install            | `uv sync`                                | `npm install`          |
| Run dev server     | `uv run --env-file ../.env uvicorn app.main:app --reload --port 8000 --timeout-graceful-shutdown 1` | `npm run dev` |
| Test               | `uv run pytest`                          | `npm test`             |
| Lint               | `uv run ruff check .`                    | `npm run lint`         |
| Format             | `uv run ruff format .`                   | `npm run format`       |
| Format check       | `uv run ruff format --check .`           | `npm run format:check` |
| Type check         | `uv run ty check`                        | `npm run typecheck`    |
| Dependency audit   | `uvx pip-audit` (see CI for the exact form) | `npm audit --omit=dev` |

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

CI enforces rule 1: on every PR, `scripts/check_component_tests.py` fails if a changed
backend/frontend source file has no matching test file. Tests may also live in a `__tests__/`
folder next to a frontend file. Files with no behavior of their own (`__init__.py`, Next.js
`layout.tsx`, config files) are listed in `.github/test-exempt.txt`. Add to it sparingly.

## CI

`.github/workflows/ci.yml` runs on every PR and on pushes to `main`. Run the same checks locally
before pushing.

| Job | Checks |
|---|---|
| Repo | gitleaks secret scan, every changed component has a test, the `scripts/` tests and lint |
| Backend | `ruff check`, `ruff format --check`, `ty check`, `pytest`, `pip-audit` |
| Frontend | `npm run lint`, `format:check`, `typecheck`, `test`, `npm audit` |

The backend and frontend jobs are skipped until `backend/pyproject.toml` and
`frontend/package.json` exist. When scaffolding:

- **Backend:** `uv add --dev ruff ty pytest` and commit `uv.lock` (CI runs `uv sync --locked`).
- **Frontend:** define the npm scripts `lint`, `format`, `format:check`, `typecheck`
  (`tsc --noEmit`) and `test`, and commit `package-lock.json` (CI runs `npm ci`).

Pre-commit (`.pre-commit-config.yaml`) runs ruff, gitleaks and basic file checks on each commit,
and blocks commits to `main`. Run it on everything with `uvx pre-commit run --all-files`.
Dependabot opens weekly grouped update PRs for actions, uv and npm.

CI doesn't block merging yet: branch protection isn't available on this private repo's plan.
Don't merge a PR with red checks.

## Coding conventions

- Python: type hints on public functions, checked by `ty`. `ruff` for lint and formatting.
- JS/TS: follow the ESLint config once it exists. Prefer TypeScript.
- Keep config in environment variables, read in one place (`backend/app/settings.py`; the front end reads its one variable in `frontend/src/data/api.ts`).
- Prefer small modules and clear names over comments explaining unclear code.
- API conventions (see `backend/PLAN.md` §6):
  - Routes live under `/api`, grouped by caller: `/api/aggregator/*` and `/api/customer/*`.
  - JSON uses camelCase, matching `frontend/src/data/types.ts` key for key.
  - Errors are `{"detail": "..."}`, with a `"code"` only where the client must react (`demo_full`).
  - A decision that changes nothing answers 409. Validation errors answer 422.

## Team workflow

- **Never commit to `main` directly.** Work on a feature branch named `<name>/<short-desc>`
  (e.g. `ajlan/churn-model`, `nawaf/chat-ui`) and open a PR.
- **Small, focused commits** with clear messages that say what changed and why.
- **Before starting work:** `git checkout main && git pull`, then branch. On an existing branch,
  `git fetch origin && git rebase origin/main`.
- **Before pushing:** run the targeted tests for each component you touched, then the full test
  suite, lint and type check (see Testing rules and CI).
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
