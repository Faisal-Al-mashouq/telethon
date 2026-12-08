# Product

<!-- impeccable:product-schema 1 -->

> Captured from the team handover brief (Telethon 2026, Track 2). The handover told the agent to work
> without questions, so no interview round ran. Facts marked _(inferred)_ come from the brief's
> wording rather than a confirmed answer. **Confidential: not to be shared outside the team.**

## Platform

web

## Stack

Front end: Next.js (App Router), TypeScript and Tailwind CSS, with the project's own primitives.
Backend: Python 3.13, FastAPI and Pydantic v2, a port of the front end's engine that serves the same
demo over HTTP and SSE. The front end runs on its own engine, or against the backend when
`NEXT_PUBLIC_CASERELAY_API_URL` is set. The AI layers (L0, L1) are still scripted: no model
provider has been chosen. See `REPORT.md` and `DESIGN-DECISIONS.md`.

## Users

- **Soob customer** (mobile, often mid-problem and frustrated): an eSIM that won't activate, a
  payment taken with no order, a port-in rejected. They write in Arabic or English, on web chat or
  voice, and they never know their order ID.
- **L2 reviewer, a Soob support engineer** (desktop, 1440 px, long sessions): reviews the AI
  investigator's verdict on each escalated case, then approves, edits, rejects or reassigns it.
  The primary user of the hero screen.
- **Operator support team and their AI agent** (desktop): receive approved cases with an evidence
  pack, confirm the fault and post a fix against a response-time (SLA) clock. The agent connects
  over MCP.
- **Soob support lead** (desktop): watches per-operator performance and the AI's accuracy.
- **Hackathon judges and the presenter** _(demo context)_: see each screen for roughly 30 seconds.

## Product Purpose

CaseRelay is AI-assisted customer support for **Soob (صوب)**, a Saudi marketplace that compares and
sells mobile plans, SIMs and eSIMs from several operators. Soob is a licensed broker, not an operator.
Today support runs on email and old CRMs and is slow. The worst case is a fault at one of those operators
(MVNOs such as Nova Mobile): Soob emails the operator and the fix takes days.

CaseRelay relays one structured case through four layers:

1. **L0, the front door (AI, autonomous):** Arabic and English, web chat and voice. Answers FAQs
   and status questions, verifies the customer by phone OTP, and finds their order from a plain
   description, never an order ID. Escalates what it can't solve.
2. **L1, the investigator (AI):** reads logs, traces and metrics and returns a verdict: owner (Soob,
   an operator, the customer, or unknown), confidence, evidence (trace excerpt, log lines, metric spike) and a
   written description. Groups tickets with the same root cause into one incident.
3. **L2, the human reviewer:** approves, edits, rejects with a reason, or reassigns.
   **Nothing leaves Soob without a human's approval.**
4. **Operator bridge:** approved operator-side cases go to an operator portal and to an MCP
   server for the operator's own AI agent, with an SLA timer, automatic reminders and a
   per-operator scorecard.

Every affected customer gets an automatic status update in their own language.

**Success:** cross-party tickets close in hours instead of days, with a human approving every
diagnosis.

## Positioning

The case is one structured object that moves from the customer, through an AI investigator and a
human reviewer, to the party that owns the fault, carrying its own evidence. Competing helpdesks
route messages; CaseRelay routes a diagnosed, approved case across a company boundary, to a human
or to the other company's agent, and closes the loop back to every affected customer.

## Operating Context

- Soob engineers work in a review queue sorted by SLA risk, open the evidence in Logfire when they
  need depth, and act in one click on the common case.
- Many customers hit the same fault at once; the reviewer approves an **incident**, not 20 tickets.
- Operators run their own support teams and, increasingly, their own AI agents.
- Customers are in Saudi Arabia; Arabic is right-to-left and must be a first-class, mirrored
  layout, not a translation.

## Capabilities and Constraints

- Every screen works in English and Arabic (full RTL), with a language toggle always visible.
- Customer chat is mobile-first; every other screen is desktop-first at 1440 px.
- AI output always carries an "AI" tag and its confidence; human actions show who and when.
- Customers never see order IDs. Staff views mask personal data by default.
- The case engine runs in the browser or on the FastAPI backend. The L0 and L1 agents, Logfire
  and voice (HUMAIN) are still mocked behind interfaces. The MCP tools are served over HTTP with a
  token per operator; the MCP transport itself is not built yet.
- Terminology: **case** (one customer's escalation), **incident** (cases grouped by root cause),
  **verdict** (L1's owner + confidence + evidence + description), **owner** (Soob / operator /
  customer / unknown), **response time / SLA**, **evidence pack**.
- Operators: the brands Soob sells (Nova, Rawabi, Sahab) are MVNOs, so every screen, document
  and model prompt calls them **operators** (مشغّل). The code still says `aggregator`
  (`aggregatorId`, the `aggregator` owner value, `/api/aggregator/*`); don't rename it.
- Seeded demo scenarios: (1) payment captured but order not created, Soob; (2) Nafath identity
  callback times out, Soob; (3) bundle not applied after top-up, Soob; (4) activation stuck at the
  operator's provisioning step, operator; (5) eSIM profile download fails, operator; (6)
  number port-in rejected, operator; (7) data bundle active but no internet because mobile data
  is set to the other SIM, customer. A customer-side fault sends the customer the fix steps and
  opens no partner case.

## Brand Commitments

- Product name **CaseRelay**; client **Soob (صوب)**. Soob's brand colours and logo are **unknown**:
  use a neutral, tasteful placeholder palette that is easy to swap.
- Voice: calm, credible enterprise tool, not a flashy chatbot.
- Typeface: a real Arabic face (IBM Plex Sans Arabic, named in the brief). Latin text uses Geist
  since the calmer redesign (see `DESIGN-DECISIONS.md`).

## Evidence on Hand

- No real customer data, metrics, logos or testimonials exist. All demo data is synthetic and built
  around the seven seeded scenarios; operator names are invented placeholders.
- Do not fabricate performance claims beyond the headline goal ("hours instead of days").

## Product Principles

1. **A human approves every diagnosis.** No screen may suggest a case left Soob without it.
2. **Show the evidence, not just the answer.** Every AI verdict carries confidence and the proof
   behind it; low confidence is shown honestly, never hidden.
3. **One case, many parties, one story.** The same case reads consistently from the customer's
   tracker to the operator's portal.
4. **Speak the customer's language.** Arabic and English are equal; RTL is mirrored, not patched.
5. **Privacy by default.** Mask personal data for staff; never expose internal IDs to customers.

## Accessibility & Inclusion

- WCAG 2.2 AA text contrast on every screen _(stated in the brief's review checks)_.
- The L2 console must be fully operable by keyboard.
- Respect `prefers-reduced-motion`.
