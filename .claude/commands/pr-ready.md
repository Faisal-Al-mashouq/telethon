---
description: Run checks on the current branch and draft a PR description
---

Get the current branch ready for a pull request.

1. Run `git status` and `git branch --show-current`. If the branch is `main`, stop and tell me to
   create a feature branch named `<name>/<short-desc>` first.
2. Run `git fetch origin` and check whether the branch is behind `origin/main`. If it is, tell me
   to rebase (`git rebase origin/main`) before continuing. Don't rebase without asking.
3. Look at `git diff origin/main...HEAD --stat` to see which parts changed, then run the checks
   from CLAUDE.md for each part that changed (backend: ruff + pytest, frontend: lint + tests).
   Skip a part only if it has no code yet, and say so.
4. Scan the diff for secrets (API keys, tokens, passwords, `.env` contents). Check that any new
   environment variable is also in `.env.example`.
5. Report results: what passed, what failed with the relevant output, anything skipped.
6. Draft a PR description with these sections: **What**, **Why**, **How to test**, **Notes**
   (open questions, follow-ups). Base it on the commits (`git log origin/main..HEAD`) and the diff.
7. Ask whether to push and open the PR with `gh pr create`. Don't do it without a yes.
