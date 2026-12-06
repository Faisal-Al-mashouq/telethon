---
description: Sync with main and create a feature branch
argument-hint: <name>/<short-desc>
---

Start a new piece of work on branch `$ARGUMENTS`.

1. If `$ARGUMENTS` is empty or doesn't look like `<name>/<short-desc>` (e.g. `nawaf/chat-ui`),
   ask me for the branch name.
2. Run `git status`. If there are uncommitted changes, stop and ask what to do with them.
3. `git checkout main && git pull --rebase origin main`
4. `git checkout -b $ARGUMENTS`
5. Confirm the branch is created and up to date with `main`.
