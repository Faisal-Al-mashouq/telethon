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
`NEXT_PUBLIC_CASERELAY_API_URL` is set. The AI layers (L0, L1) call any OpenAI-compatible chat API
when the backend has a key. Without one, L0 follows fixed rules and L1 runs scripted checks. See
`REPORT.md` and `DESIGN-DECISIONS.md`.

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
2. **L1, the investigator (AI):** reads what Soob holds from its own side and returns a verdict:
   owner (Soob, an operator, the customer, or unknown), confidence, evidence (trace excerpt, log
   lines, metric spike) and a written description. It never reads inside an operator's systems. The
   least it needs is the order record and Soob's log of its calls to the operator's API. It groups
   reports into one incident only when the failure, the operator and the product all match.
3. **L2, the human reviewer:** approves, edits, rejects with a reason, or reassigns.
   **Nothing leaves Soob without a human's approval.** One approval names a partner as at fault and
   messages every affected customer, so a person owns it. A later report of the same fault goes out
   on that approval, and the reviewer can end it at any time: one decision per fault, not per
   customer.
4. **Operator bridge:** approved operator-side cases go to an operator portal that works from a
   link, and to API tools for the operator's own AI agent, with an SLA timer, automatic reminders
   and a per-operator scorecard. The operator can return a case that isn't theirs, with a reason.

## One Product, Two Ways In

A fault reaches CaseRelay in one of two ways, and leaves in one way.

- **Sentinel sees it first.** It watches the service events Soob already receives and opens an
  incident when an expected step is overdue, before anyone calls. It then gets each affected
  customer repaired: a retry on Soob's own systems, or a playbook that runs on the operator's
  systems once a person approves it.
- **A customer reports it first.** L0 takes the report, L1 diagnoses it and L2 approves it. This is
  the path for what the events don't show: a fault on the customer's side, a feed Soob doesn't
  have yet, or a customer who writes in before the fix lands.
- **The way out is the same.** A cause that sits inside an operator still needs that operator to
  fix it. The operator bridge carries the case there with its evidence and a clock, and every
  affected customer is told. Sentinel finds the affected customers and gets them repaired before
  they call; the relay gets the cause fixed by the operator that owns it.

Today the two halves run side by side and keep separate counts. Sending a Sentinel incident to the
operator through the bridge is the next step, and it is not built (`docs/sentinel/DESIGN.md` §9).

**One rule for approvals.** A person at Soob approves three things: every diagnosis an AI writes,
anything sent to another company or run on its systems, and any fix that touches more than 200
customers. One thing runs alone: a low-risk, reversible retry on Soob's own systems for 200
customers or fewer, and its customers are told only after the fix is verified.

**Success:** a fault is found before the customer calls where the events allow it, and a
cross-party case closes in hours instead of days, with a person approving every diagnosis.

## Positioning

The case is one structured object that moves from the customer, through an AI investigator and a
human reviewer, to the party that owns the fault, carrying its own evidence. Competing helpdesks
route messages; CaseRelay routes a diagnosed, approved case across a company boundary, to a human
or to the other company's agent, and closes the loop back to every affected customer.

What no single operator can do: Soob sells for every operator, so the others are a control group.
When Nova releases 0 of 23 eSIM profiles while the others release 61 of 63 over the same window,
the reviewer can show whose fault it is. Ticket exchange between companies already exists
(e-bonding, TMF621); it moves a ticket, not a diagnosis with its evidence and a person's approval.

## Business Model and Adoption

The pitch deck (rev 7) is the source of truth for the business case, and this section follows it.
The figures are the deck's model estimates and the price is marked "proposed" on the slide. The
model itself (`roi_model_v2.py`, v2.2) is kept with the pitch, not in this repo.

- **Who buys:** any Saudi MNO, MVNO or MVNO platform. **Soob is the pilot partner and the
  reference, not the money case:** at about 250,000 lines its three-year return is below 1×.
- **Price (proposed), per line per year:** SAR 0.80 for an MNO (core 0.55 + L0 0.25) and SAR 1.00
  for an MVNO or platform (0.70 + 0.30), with a floor of SAR 15,000 a month. Billed monthly.
- **Who joins free:** the buyer's partners. That is host MNOs, MVNEs, eSIM vendors and the MVNOs on
  a platform (Nova, Rawabi and Sahab in the demo). The portal and the agent tools cost them
  nothing. A fee would give them a reason to stay on email.
- **Wording:** say "partner operators join free", never "operators join free". On the slides
  "operator" (مشغّل) is the buyer, so a judge would hear that the buyer pays nothing.
- **The unit of value is a support contact, at SAR 6.59:** the SAR 4,000 Nitaqat floor wage × 1.1175
  for GOSI ÷ 739 contacts per agent a month, plus SAR 0.54 for the seat. Sentinel avoids contacts:
  customers are repaired before they call. The relay shortens the contacts that still happen and
  removes the repeats, because every affected customer is told on approval and again on the fix.
  The stage backend sets `SENTINEL_COST_PER_CONTACT_SAR=6.59`; the code's default is still the
  retired SAR 11.
- **Return for a buyer the size of Zain (8.1 million lines), model estimate:** SAR 15.6M of costs
  cut a year against a fee of SAR 6.5M, so SAR 9.1M net. That is 2.4× (1.8× over three years), with
  payback in month 17 and 1.4× in the pessimistic case. It breaks even at SAR 2.74 per contact.
- **Before proof:** a 90-day pilot at SAR 50,000, credited against onboarding if the gates pass.
- **Why a partner operator joins:** the portal needs no integration, the case arrives diagnosed
  with evidence, and they can return it with a reason. Their own agent can use the API tools.
- **The SLA:** CaseRelay does not invent one. It times the SLA in the partner's agreement with the
  buyer and keeps the record. Each partner has its own setting (4, 6 and 8 hours in the demo).
- **What a pilot measures:** contacts avoided, time to close a cross-party case, repeat contacts
  per incident, reviewer minutes per case, and how often the reviewer changes L1's verdict.
- **Order of work after the hackathon:** a pilot on real events; Sentinel incidents sent to the
  partner through the bridge; checking a partner's fix before a customer is told "fixed"
  (Sentinel does this today, the relay takes the partner's word); a webhook into the partner's
  ticket system; the MCP transport.
- **Tried and removed:** pausing a failing product's listing on Soob. It stops too much for one
  fault.

Assumed, and to confirm in a pilot: that partner agreements carry an SLA, and the buyer's real
ticket volume, the share that is partner-side and the days to close one.

Answers for judges are in `docs/JUDGE-QA.md`.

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
- The case engine runs in the browser or on the FastAPI backend. L0 and L1 use a model when the
  backend has a key and are scripted without one; the stage runs without a key. The case's verdict
  is the written one either way. L1's telemetry is fixtures, and Logfire and voice (HUMAIN) are
  still mocked behind interfaces. The MCP tools are served over HTTP with a token per operator; the
  MCP transport itself is not built yet.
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
- Do not fabricate performance claims beyond the headline goal ("hours instead of days"). That is
  a target, not a result.
- The confidence on a verdict (92% in Scenario 5) is written into the demo case. It is not a
  measured accuracy, and the scorecard's 30-day history is sample data.

## Product Principles

1. **A person approves every diagnosis, and everything that crosses the company line.** No screen
   may suggest a case left Soob without it. The one thing that runs alone is a small, reversible
   retry on Soob's own systems (see "One rule for approvals").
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
