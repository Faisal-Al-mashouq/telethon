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
