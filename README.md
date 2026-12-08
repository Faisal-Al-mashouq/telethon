# Telethon: Track 2 (Telecom AI)

Hackathon project for T2 (Saudi). Team: Faisal, Ajlan, Nawaf.

**CaseRelay** relays one diagnosed, approved support case from the customer, through an AI
investigator and a human reviewer, to whoever owns the fault, and keeps every affected customer
updated in Arabic or English. Confidential: not to be shared outside the team.

- [REPORT.md](REPORT.md): what's built, how to run it, the demo click-path and what's still open. Start here.
- [CLAUDE.md](CLAUDE.md): setup, commands, testing rules and team workflow.
- [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md), [DESIGN-DECISIONS.md](DESIGN-DECISIONS.md), [backend/PLAN.md](backend/PLAN.md): the details.

Quick start, from the repo root:

```bash
cp .env.example .env
(cd backend && uv sync) && (cd frontend && npm install)
bash -c 'trap "kill 0" EXIT; (cd backend && uv run --env-file ../.env uvicorn app.main:app --reload --port 8000 --timeout-graceful-shutdown 1) & (cd frontend && NEXT_PUBLIC_CASERELAY_API_URL=http://localhost:8000 npm run dev -- -p 3100) & wait'
```

Then open http://localhost:3100/en/overview. Press Shift+D for the presenter panel.

Sentinel (proactive detection and self-healing) is at http://localhost:3100/en/sentinel; Shift+D there shows its defect buttons. The 70-second script is in [docs/sentinel/DESIGN.md](docs/sentinel/DESIGN.md) §14.

## Run the demo

For the stage, use the launcher instead of the dev servers. It runs the backend without reload and a
production build of the front end, keyless (rules-based L0, scripted L1) unless you pass `-Live`. From a
PowerShell window at the repo root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 start       # backend :8600, front end :3600, then preflight
powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 preflight   # re-check any time; exits 1 on any red
powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 reset       # Sentinel and the relay back to the seed
powershell -ExecutionPolicy Bypass -File scripts/demo.ps1 stop        # kills only what start started
```

- Stage: http://localhost:3600/en/demo (or `/ar/demo`); the customer phone is `/ar/chat`.
- `start` refuses busy ports (it prints the owner) and a tree with uncommitted changes, because the
  build would not match the commit preflight checks. `-Force` overrides both.
- Flags: `-Port 3720 -ApiPort 8720` to move it (reset, preflight and stop then reuse the saved ports
  from `var/demo.ports`), `-CostPerContact 11` for Sentinel's value tile (default SAR 6.59, the deck
  value: 309 avoided reads SAR 2,036), `-Live` to use the model key from `.env`, `-Rebuild` to force
  `next build`, `-DryRun` to print the plan.
- It uses Node 22 from `C:\Users\ajlan\tools\node22` when present (Next.js 16 needs 20.19 or newer) and
  sets `FRONTEND_ORIGIN` to both `localhost` and `127.0.0.1`, `STREAM_MAX_SECONDS=1800` and
  `SENTINEL_COST_PER_CONTACT_SAR`. The front end is rebuilt only when HEAD or the API URL changed.
- Preflight checks: `/api/health` (keyless), backend commit = front end `caserelay-build` meta = HEAD,
  CORS from both origins, a Sentinel dry run over the API (plant eSIM → Nova, 312 → approve → 309
  verified + 3 to a person, value = 309 × cost), every route in EN and AR (including `/demo` and
  `/chat`), then a reset of both demos.
- Logs and pids are in `var/` (git-ignored). Run it in a console window: piping its output (`| tail`)
  keeps the pipe open as long as the servers run.
