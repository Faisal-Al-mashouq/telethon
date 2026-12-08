# Judges' questions: the relay

Confidential: team only. The answers the team agreed on 8 Dec 2026 for the relay half of the pitch
(customer, L0, L1, L2, the operator). Sentinel's talking points are in
[sentinel/DEMO-RUNBOOK.md](sentinel/DEMO-RUNBOOK.md) §7, and the answer for each open engineering
gap is in [GAPS.md](GAPS.md).

Each answer says what stands behind it:

- **Built**: the code does it and a test covers it.
- **Demo data**: true of the synthetic demo only. Say "in our demo".
- **Position**: what the team proposes. Nobody at Soob or an operator has confirmed it.

## How the pitch is scored

Two sheets of 100 points. Each criterion is scored 1 to 5, then multiplied by its weight.

| Business sheet | Weight | Technical sheet | Weight |
|---|---|---|---|
| Business viability: who pays, why a telecom provider would adopt it, costs and return | ×7 | Technical feasibility: sound, and a provider could build and run it | ×6 |
| Customer value: a clear, measurable improvement to the customer's journey | ×5 | Innovation: different from current telecom CX solutions | ×5 |
| Scalability and market potential: beyond one provider, KSA and the region | ×5 | Problem fit: a real problem in the track, backed by evidence | ×4 |
| Pitch: a clear story within 6 minutes, questions answered well | ×3 | Usefulness: measurable benefit for customers and the provider | ×5 |

Business viability is the largest block (35 points) and no code earns it. It needs the slide on
who pays, what it costs and what comes back.

The stage demo is 100 seconds: Sentinel for about 45, then the relay for about 55 (runbook §4).

## The answers

| If they ask | Say | Behind it |
|---|---|---|
| Who pays? | Soob, monthly. Operators join free: each one that joins makes it worth more to Soob, and a fee would give them a reason to stay on email. | Position. Keep it in line with the pitch's business case. |
| What comes back? | Support hours saved on operator-side cases, and fewer complaints escalated to the regulator. The running cost is a few model calls per case, plus hosting. | Position. Three numbers are still needed from Soob: tickets per month, the share that are operator-side, and the median days to close one. Label anything else as an assumption. |
| Why would an operator log into your portal? | It works from a link, with no integration. The case arrives diagnosed, with evidence, which saves their triage. And they can say "not ours" with a reason. Their own AI agent can use the API tools instead, and a webhook into their ticket system is next. | Built: the portal, the tools over HTTP with a token per operator, return to Soob. Not built: the webhook and the MCP transport. |
| What makes your SLA binding on us? | We don't invent one. We time the SLA already in your agreement with Soob, and keep the record. If a judge says there is no such SLA: the scorecard is the record to negotiate one from. | Position: we assume those agreements carry SLAs. Demo data: 4, 6 and 8 hours for Nova, Rawabi and Sahab. |
| Is the verdict on screen the model's? | On stage, no. The stage runs without a model key, so L1 follows the scripted checks. With a key, the model chooses its own checks from the same read-only tools. The case's verdict stays the written one either way. | Built, as described. The stage default is in runbook §1. |
| What does 92% mean? | It is the confidence written into this demo case, not a measured accuracy. A pilot would measure how often the reviewer changes the verdict. | Demo data. |
| Our systems have no traces. What does L1 read on day one? | Order records and Soob's own log of its calls to the operator's API, with the responses. The trace view is a clearer picture of the same data. L1 never reads inside an operator's systems. | Position. The demo's evidence is fixtures; L1's tools are the place a real source plugs in (GAPS 35). |
| Why keep a person at L2? | One approval names a partner as at fault and messages every affected customer. That is a decision a person should own. It is one decision per fault, not per customer. | Built: no diagnosis reaches an operator or a customer before an approval. |
| A report arrives for another operator, or another product, while an approval stands. Does it go out? | No. A later report joins an approved incident only when the failure, the operator and the product all match. Anything else waits for a reviewer, and the reviewer can end the standing approval at any time. | Built: `sameFault` and `stopAutoJoin`. |
| A government-side check declines an activation. Who owns it? | No operator does. The comparison shows it, because every operator fails at once. We have no demo scenario for it yet. | Position. Not built. |
| What is new here? | Soob sells for every operator, so it can show whose fault it is: Nova 0 of 23, the others 61 of 63, over the same window. No single operator has that view. And the case that crosses the company line carries a diagnosis, its evidence and a person's approval, not a ticket number. | Built for Scenario 5. Demo data. |
| Ticket exchange between companies exists already (e-bonding, TMF621). | Yes. Those move a ticket. We move a diagnosed case that a person approved, with evidence, to a person or to their agent, and tell every affected customer. | Position. |
| If Sentinel finds the fault first, why the relay? | Sentinel covers the faults that show in Soob's own service events. The relay covers the ones a customer reports first. | Built: both exist, and [OVERVIEW.md](OVERVIEW.md) keeps "detect" for Sentinel and "report" for the relay. Their customer counts are never added together. |
| Can an operator push a case back? | Yes, with a required reason. Its clock stops, the cases go back to review, and no customer is told anything new. | Built. Keep it for questions; it is not in the stage path. |
| Do you pause the product on Soob while it is broken? | No. We tried it and took it out: pausing a listing stops too much for one fault. | Decision of 8 Dec 2026 (DESIGN-DECISIONS.md). |

## Don't claim as new

A judge who knows the field will have seen these:

- A case another company's AI agent can read over MCP. TM Forum members have shown agent-to-agent
  ticket handling. Say it is how the operator's agent connects, not that it is the invention.
- "One complaint fixes everyone." Operators already group complaints by root cause. Keep it as a
  customer benefit.
- A bilingual or voice chatbot.

## Keep for questions only

Return to Soob, the "Stop auto-join" button and the standing approval count are built and tested.
They are not on the 55-second path.

## Not checked

- The agreements between Soob and its operators: whether they carry an SLA, and what Soob could
  ask of an operator under them.
- Any real number from Soob. Every figure on screen is synthetic.
- L1's accuracy on real cases.
