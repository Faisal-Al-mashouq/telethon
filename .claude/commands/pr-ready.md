---
description: Run checks on the current branch and draft a PR description
---

Get the current branch ready for a pull request.

1. Run `git status` and `git branch --show-current`. If the branch is `main`, stop and tell me to
   create a feature branch named `<name>/<short-desc>` first.
2. Run `git fetch origin` and check whether the branch is behind `origin/main`. If it is, tell me
   to rebase (`git rebase origin/main`) before continuing. Don't rebase without asking.
3. Look at `git diff origin/main...HEAD --stat` and list each component (module, route, UI
   component) that changed. Run `python3 scripts/check_component_tests.py --base origin/main`
   (the same check CI runs). Also flag any component whose tests weren't updated for new behavior.
4. Run the targeted tests for each changed component by path (e.g.
   `uv run pytest backend/tests/test_<module>.py`, `npm test -- <path>`), one component at a time.
   Then run everything CI runs (see the CI section of CLAUDE.md):
   - backend: `ruff check`, `ruff format --check`, `ty check`, `pytest`
   - frontend: `npm run lint`, `format:check`, `typecheck`, `test`
   - repo: `uvx pre-commit run --all-files`, and `uvx pytest scripts/tests` if `scripts/` changed
   Skip a part only if it has no code yet, and say so.
5. Scan the diff for secrets (API keys, tokens, passwords, `.env` contents). Check that any new
   environment variable is also in `.env.example`. Flag any test that was deleted, skipped, or
   loosened.
6. Report results: a per-component table (component, test file, targeted command, pass/fail),
   then full-suite and lint results, failures with the relevant output, and anything skipped.
7. Draft a PR description with these sections: **What**, **Why**, **How to test** (include the
   targeted test commands), **Notes** (open questions, follow-ups). Base it on the commits
   (`git log origin/main..HEAD`) and the diff.
8. Ask whether to push and open the PR with `gh pr create`. Don't do it without a yes.
