"""The seeded synthetic world (docs/sentinel/DESIGN.md §12): 12,000 subscribers, the planted
defects, the controls, the healthy background feed and the outcome plan for the fixes.

Planted counts are placed exactly, never sampled: randomness only picks attributes that don't
matter and the timestamps between pinned first and last ones. Every inject timestamp is relative to
the inject time `T`, so a fake clock gives identical results. Raw MSISDNs exist only inside
`build_population`: they are hashed (keyed) and masked, then dropped.
"""

import hashlib
import hmac
import random
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from functools import cache

from app.domain.types import Locale
from app.privacy import mask_phone
from app.sentinel.models import (
    DIM_ESIM_VENDOR,
    DIM_PAYMENT_ROUTE,
    DefectId,
    EventType,
    PayloadValue,
    PlaybookId,
    SentinelEvent,
)

SEED = 20261209
SUBSCRIBERS = 12_000
SECOND = 1_000
MIN = 60 * SECOND
HOUR = 60 * MIN
DAY = 24 * HOUR

HASH_KEY = hashlib.sha256(f"caserelay-sentinel-{SEED}".encode()).digest()

# The fleet is labels only: six models with fixed tuple lengths, because `rng.choice` over a
# different length would shift every later draw and move the planted counts (312, 309 + 3).
DEFECT_MODEL = "Galaxy A56 5G"
DEFECT_FIRMWARE, SIBLING_FIRMWARE = "A566BXXS6CZK2", "A566BXXS6CZJ1"
MODELS = (
    DEFECT_MODEL,
    "iPhone 17",
    "iPhone 16",
    "Galaxy S25",
    "Galaxy A36 5G",
    "Redmi Note 15 Pro",
)
OTHER_MODELS = MODELS[1:]  # the background never draws the defect model
FIRMWARE: dict[str, tuple[str, ...]] = {
    DEFECT_MODEL: (DEFECT_FIRMWARE, SIBLING_FIRMWARE),
    "iPhone 17": ("iOS 27.1", "iOS 27.2"),
    "iPhone 16": ("iOS 26.6", "iOS 27.1"),
    "Galaxy S25": ("One UI 8.5",),
    "Galaxy A36 5G": ("One UI 8.0", "One UI 8.5"),
    "Redmi Note 15 Pro": ("HyperOS 2.0", "HyperOS 3.0"),
}
PLANS = ("Data-S", "Data-XL", "Unlimited")
REGIONS = {"Riyadh": "RUH", "Jeddah": "JED", "Dammam": "DMM", "Madinah": "MED"}
# Three payment routes, relabelled 1:1 (more routes would change the RNG draws). Card · PSP-2 is
# the planted defect; real brands appear only as a dimension, never in an incident title.
ROUTE_A, ROUTE_B, ROUTE_C = "mada · PSP-1", "Card · PSP-2", "Apple Pay · PSP-1"
APN_OLD, APN_NEW = "apn-v13", "apn-v14"

# Baselines p0 (seeded 7-day history, §12.1).
BASELINE_ESIM_FAILURE = 0.02
BASELINE_NO_ORDER = 0.001
BASELINE_SILENT = 0.005

# Planted sets in allocation order (§12.1): name -> size.
PLANTED_SETS: tuple[tuple[str, int], ...] = (
    ("esim_defect", 1_733),
    ("esim_sibling_1", 400),
    ("esim_sibling_2", 350),
    ("esim_sibling_3", 1_100),
    ("esim_sibling_4", 600),
    ("silent", 1_600),
    ("payment_b", 37),
    ("payment_a", 68),
    ("payment_c", 52),
    ("control_esim", 500),
    ("control_payment", 200),
)
ESIM_SETS = ("esim_defect", "esim_sibling_1", "esim_sibling_2", "esim_sibling_3", "esim_sibling_4")
ESIM_DEFECT_FAILURES = 312
SIBLING_FAILURES = {
    "esim_sibling_1": 8,
    "esim_sibling_2": 7,
    "esim_sibling_3": 22,
    "esim_sibling_4": 12,
}
CONTROL_ESIM_FAILURES = 10
SILENT_ON_NEW_APN = 430
SILENT_COUNT = 412
BACKGROUND_SPLIT = (("nova", 917), ("rawabi", 2_100), ("sahab", 2_343))

# Outcome plan (§12.2): how many verify on attempt 1, on attempt 2, never.
ESIM_OUTCOMES = (304, 5, 3)
SILENT_OUTCOMES = (400, 5, 7)
CREDIT_SAR = 20

# Background feed: flows per second; one flow is 1 to 3 events (about 20 events/s).
BACKGROUND_FLOWS_PER_SECOND = 12


def pseudonym(value: str) -> str:
    """Keyed (HMAC-SHA256) pseudonymous id: an unkeyed hash of a phone number reverses fast."""
    return hmac.new(HASH_KEY, value.encode(), hashlib.sha256).hexdigest()[:16]


@dataclass(frozen=True, slots=True)
class SubscriberTemplate:
    """One subscriber's attributes and healthy 7-day summary; times are offsets before reset."""

    index: int
    subscriber_id: str
    msisdn_masked: str
    eid: str
    language: Locale
    aggregator_id: str
    device_model: str
    firmware: str
    esim_vendor: str
    plan_family: str
    region: str
    cell_id: str
    apn_profile: str
    payment_route: str
    line_age_ms: int
    charged_ago_ms: int
    attach_days_7d: int
    sessions_7d: int
    last_session_ago_ms: int


@dataclass(frozen=True, slots=True)
class CellHealth:
    cell_id: str
    region: str
    failure_rate: float
    sessions_per_hour: int


@dataclass(frozen=True)
class Population:
    """Immutable template of the seeded world. Treat every container as read-only."""

    subscribers: tuple[SubscriberTemplate, ...]
    sets: dict[str, tuple[str, ...]]
    esim_failing: tuple[str, ...]  # the 312 defect activations that never download
    sibling_failing: frozenset[str]  # the 49 control failures that recover
    control_failing: frozenset[str]  # the 10 control-inject failures that recover
    silent_ids: tuple[str, ...]  # the 412 silent lines
    cells: dict[str, CellHealth]
    outcomes: dict[str, int | None]  # attempt that verifies (None: never)
    verify_delay_ms: dict[str, int]
    by_id: dict[str, SubscriberTemplate]
    set_by_id: dict[str, str]

    def subscriber(self, subscriber_id: str) -> SubscriberTemplate:
        return self.by_id[subscriber_id]

    def set_of(self, subscriber_id: str) -> str:
        return self.set_by_id[subscriber_id]


@dataclass(frozen=True, slots=True)
class _Traits:
    aggregator_id: str
    device_model: str
    firmware: str
    esim_vendor: str
    plan_family: str
    apn_profile: str
    payment_route: str


def _plan(rng: random.Random, aggregator_id: str, *, allow_xl: bool = True) -> str:
    if aggregator_id == "rawabi" or not allow_xl:
        return rng.choice(("Data-S", "Unlimited"))
    return rng.choice(PLANS)


def _any_model(rng: random.Random) -> tuple[str, str]:
    model = rng.choice(OTHER_MODELS)
    return model, rng.choice(FIRMWARE[model])


def _traits(rng: random.Random, name: str, i: int, aggregator_id: str) -> _Traits:
    """Attributes for the i-th member of a planted set (or of the background pool)."""
    route = rng.choice((ROUTE_A, ROUTE_C))
    vendor = rng.choice(("A", "B"))
    model, firmware = _any_model(rng)
    plan = _plan(rng, aggregator_id)
    apn = APN_OLD
    match name:
        case "esim_defect":
            model, firmware, vendor = DEFECT_MODEL, DEFECT_FIRMWARE, "B"
        case "esim_sibling_1":
            model, firmware, vendor = DEFECT_MODEL, DEFECT_FIRMWARE, "A"
        case "esim_sibling_2":
            model, firmware, vendor = DEFECT_MODEL, SIBLING_FIRMWARE, "B"
        case "esim_sibling_3":
            vendor = "B"
        case "esim_sibling_4":
            vendor = "A"
            plan = _plan(rng, aggregator_id, allow_xl=False)
        case "silent":
            plan = "Data-XL"
            apn = APN_NEW if i < SILENT_ON_NEW_APN else APN_OLD
        case "payment_b":
            route = ROUTE_B
        case "payment_a":
            route = ROUTE_A
        case "payment_c":
            route = ROUTE_C
        case "control_esim":
            model, firmware, vendor = "Galaxy S25", "One UI 8.5", "A"
        case "control_payment":
            route = ROUTE_A if i < 100 else ROUTE_C
    return _Traits(aggregator_id, model, firmware, vendor, plan, apn, route)


def _set_aggregator(name: str, i: int) -> str:
    if name.startswith("esim_") and name != "esim_sibling_4":
        return "nova"
    match name:
        case "esim_sibling_4":
            return "rawabi" if i < 300 else "sahab"
        case "silent":
            return "rawabi"
        case "control_esim":
            return "nova"
    return "sahab"  # payment and control payments


def _background_aggregator(i: int) -> str:
    for aggregator_id, size in BACKGROUND_SPLIT:
        if i < size:
            return aggregator_id
        i -= size
    raise ValueError("background index out of range")


def _cells(rng: random.Random) -> dict[str, CellHealth]:
    """Every cell 1.0-1.3% session failures, so no cell is over 1.3x its neighbours' median."""
    cells: dict[str, CellHealth] = {}
    for region, prefix in REGIONS.items():
        for n in range(1, 6):
            cell_id = f"{prefix}-{n:02d}"
            rate = round(rng.uniform(0.010, 0.013), 4)
            cells[cell_id] = CellHealth(cell_id, region, rate, rng.randint(400, 900))
    return cells


def _plan_outcomes(
    rng: random.Random, ids: Iterable[str], split: tuple[int, int, int]
) -> dict[str, int | None]:
    ordered = sorted(ids)
    rng.shuffle(ordered)
    first, second, _ = split
    plan: dict[str, int | None] = {}
    for n, subscriber_id in enumerate(ordered):
        plan[subscriber_id] = 1 if n < first else 2 if n < first + second else None
    return plan


@cache
def build_population(seed: int = SEED) -> Population:
    rng = random.Random(seed)
    slots = list(range(SUBSCRIBERS))
    rng.shuffle(slots)
    numbers = rng.sample(range(10**8), SUBSCRIBERS)
    cells = _cells(rng)
    cell_ids = sorted(cells)

    # Who goes where: planted sets first (exact sizes), then the background pool.
    membership: list[tuple[str, int, str]] = []  # (set name, index in set, aggregator)
    for name, size in PLANTED_SETS:
        membership += [(name, i, _set_aggregator(name, i)) for i in range(size)]
    background = SUBSCRIBERS - len(membership)
    membership += [("background", i, _background_aggregator(i)) for i in range(background)]

    templates: list[SubscriberTemplate | None] = [None] * SUBSCRIBERS
    sets: dict[str, list[str]] = {name: [] for name, _ in PLANTED_SETS}
    sets["background"] = []
    for slot, (name, i, aggregator_id) in zip(slots, membership, strict=True):
        traits = _traits(rng, name, i, aggregator_id)
        msisdn = f"+9665{numbers[slot]:08d}"
        cell_id = rng.choice(cell_ids)
        template = SubscriberTemplate(
            index=slot,
            subscriber_id=pseudonym(msisdn),
            msisdn_masked=mask_phone(msisdn),
            eid=pseudonym(f"eid:{msisdn}"),
            language="ar" if rng.random() < 0.7 else "en",
            aggregator_id=traits.aggregator_id,
            device_model=traits.device_model,
            firmware=traits.firmware,
            esim_vendor=traits.esim_vendor,
            plan_family=traits.plan_family,
            region=cells[cell_id].region,
            cell_id=cell_id,
            apn_profile=traits.apn_profile,
            payment_route=traits.payment_route,
            line_age_ms=rng.randint(30, 900) * DAY,
            charged_ago_ms=rng.randint(1, 30) * DAY - rng.randint(0, HOUR),
            attach_days_7d=rng.randint(5, 7),
            sessions_7d=rng.randint(20, 300),
            last_session_ago_ms=rng.randint(MIN, 23 * HOUR),
        )
        templates[slot] = template
        sets[name].append(template.subscriber_id)

    subscribers = tuple(t for t in templates if t is not None)
    frozen_sets = {name: tuple(ids) for name, ids in sets.items()}
    esim_failing = frozen_sets["esim_defect"][:ESIM_DEFECT_FAILURES]
    sibling_failing = frozenset(
        s for name, count in SIBLING_FAILURES.items() for s in frozen_sets[name][:count]
    )
    silent_ids = frozen_sets["silent"][:SILENT_COUNT]

    outcome_rng = random.Random(seed + 1)
    outcomes = _plan_outcomes(outcome_rng, esim_failing, ESIM_OUTCOMES)
    outcomes |= _plan_outcomes(outcome_rng, silent_ids, SILENT_OUTCOMES)
    outcomes |= dict.fromkeys(frozen_sets["payment_b"], 1)
    verify_delay_ms = {s: outcome_rng.randint(600, 2_000) for s in sorted(outcomes)}

    return Population(
        subscribers=subscribers,
        sets=frozen_sets,
        esim_failing=esim_failing,
        sibling_failing=sibling_failing,
        control_failing=frozenset(frozen_sets["control_esim"][:CONTROL_ESIM_FAILURES]),
        silent_ids=silent_ids,
        cells=cells,
        outcomes=outcomes,
        verify_delay_ms=verify_delay_ms,
        by_id={t.subscriber_id: t for t in subscribers},
        set_by_id={s: name for name, ids in frozen_sets.items() for s in ids},
    )


# Events ---------------------------------------------------------------------------------------


def make_event(
    event_id: str,
    ts: int,
    kind: EventType,
    sub: SubscriberTemplate | None = None,
    order_id: str | None = None,
    **payload: PayloadValue,
) -> SentinelEvent:
    """A trusted generator event (built without re-validation; tests validate a full set)."""
    fields: dict[str, object] = {"event_id": event_id, "ts": ts, "type": kind, "payload": payload}
    if order_id is not None:
        fields["order_id"] = order_id
    if sub is not None:
        fields |= {
            "subscriber_id": sub.subscriber_id,
            "msisdn_masked": sub.msisdn_masked,
            "aggregator_id": sub.aggregator_id,
            "device_model": sub.device_model,
            "firmware": sub.firmware,
            "esim_vendor": sub.esim_vendor,
            "eid": sub.eid,
            "cell_id": sub.cell_id,
            "region": sub.region,
            "plan_family": sub.plan_family,
            "payment_route": sub.payment_route,
            "apn_profile": sub.apn_profile,
        }
    return SentinelEvent.model_construct(**fields)  # ty: ignore[invalid-argument-type]


def _change(
    event_id: str,
    ts: int,
    kind: EventType,
    *,
    change_id: str,
    owner: str,
    component: str,
    scope_dim: str,
    scope_value: str,
    summary_en: str,
    summary_ar: str,
) -> SentinelEvent:
    return make_event(
        event_id,
        ts,
        kind,
        changeId=change_id,
        owner=owner,
        component=component,
        scopeDim=scope_dim,
        scopeValue=scope_value,
        summaryEn=summary_en,
        summaryAr=summary_ar,
    )


def _spread(rng: random.Random, count: int, first: int, last: int) -> list[int]:
    """`count` sorted timestamps with the first and last pinned exactly."""
    if count == 1:
        return [first]
    middle = sorted(rng.randint(first, last) for _ in range(count - 2))
    return [first, *middle, last]


def _payments(
    rng: random.Random, pop: Population, ids: Iterable[str], prefix: str, first_order: int, t: int
) -> list[SentinelEvent]:
    """Healthy captures, each followed by its order 1-5 s later."""
    events: list[SentinelEvent] = []
    for n, subscriber_id in enumerate(ids):
        sub = pop.subscriber(subscriber_id)
        order_id = f"SB-{first_order + n}"
        ts = rng.randint(t - 10 * MIN, t - 70 * SECOND)
        amount = rng.choice((85, 115, 150))
        events.append(
            make_event(
                f"{prefix}-{n:04d}-p", ts, "payment.captured", sub, order_id, amountSar=amount
            )
        )
        created = ts + rng.randint(SECOND, 5 * SECOND)
        events.append(make_event(f"{prefix}-{n:04d}-o", created, "order.created", sub, order_id))
    return events


RIYADH_OFFSET = timedelta(hours=3)  # Saudi Arabia keeps no DST
DEPLOY_BUILD = 4127


def deploy_version(t: int) -> str:
    """The soob-orders release that day: "2026.12.08-r3", dated in Riyadh from the inject time."""
    day = datetime.fromtimestamp(t / 1000, tz=UTC) + RIYADH_OFFSET
    return f"{day:%Y.%m.%d}-r3"


def _payment_inject(pop: Population, t: int) -> list[SentinelEvent]:
    rng = random.Random(f"{SEED}:payment")
    events = [
        _change(
            "dep-soob-orders-412",
            t - 12 * MIN,
            "deploy.completed",
            change_id="dep_soob_orders_412",
            owner="soob",
            component="soob-orders",
            scope_dim=DIM_PAYMENT_ROUTE,
            scope_value=ROUTE_B,
            summary_en=f"soob-orders {deploy_version(t)} (build {DEPLOY_BUILD}) deployed",
            summary_ar=f"نُشر ⁦soob-orders {deploy_version(t)}⁩ (البناء ⁦{DEPLOY_BUILD}⁩)",
        )
    ]
    broken = pop.sets["payment_b"]
    for n, (subscriber_id, ts) in enumerate(
        zip(broken, _spread(rng, len(broken), t - 10 * MIN, t - 70 * SECOND), strict=True)
    ):
        amount = rng.choice((85, 115, 150))
        sub = pop.subscriber(subscriber_id)
        events.append(
            make_event(
                f"pm-{n:04d}-p", ts, "payment.captured", sub, f"SB-{10_000 + n}", amountSar=amount
            )
        )
    healthy = pop.sets["payment_a"] + pop.sets["payment_c"]
    events += _payments(rng, pop, healthy, "pm-ok", 10_100, t)
    return events


def _activation(
    rng: random.Random,
    sub: SubscriberTemplate,
    prefix: str,
    order_id: str,
    issued: int,
    *,
    fails: int,
    completes: bool,
) -> list[SentinelEvent]:
    """One eSIM activation: the code, `fails` failed downloads, then (maybe) completion."""
    events = [make_event(f"{prefix}-i", issued, "esim.code_issued", sub, order_id)]
    at = issued
    for k in range(1, fails + 1):
        at = (
            issued + rng.randint(20, 200) * SECOND if k == 1 else at + rng.randint(60, 150) * SECOND
        )
        events.append(make_event(f"{prefix}-f{k}", at, "esim.download_failed", sub, order_id))
    if completes:
        earliest = max(issued + 40 * SECOND, at + 10 * SECOND)
        done = rng.randint(earliest, issued + 480 * SECOND)
        events.append(make_event(f"{prefix}-c", done, "esim.download_completed", sub, order_id))
        enabled = done + rng.randint(30, 90) * SECOND
        events.append(make_event(f"{prefix}-l", enabled, "line.enabled", sub, order_id))
    return events


def _esim_inject(pop: Population, t: int) -> list[SentinelEvent]:
    rng = random.Random(f"{SEED}:esim")
    events = [
        _change(
            "chg-nova-77",
            t - 2 * HOUR,
            "config.changed",
            change_id="NM-CHG-0877",  # 2026-0877 would trip the phone-number guard,
            owner="nova",
            component="Nova SM-DP+ profile template, pool B",
            scope_dim=DIM_ESIM_VENDOR,
            scope_value="B",
            summary_en="Nova Mobile changed SM-DP+ profile template NM-ESIM-T17 → T18 for pool B",
            summary_ar="غيّرت نوفا موبايل قالب ملفات ⁦SM-DP+⁩ من ⁦NM-ESIM-T17⁩ إلى ⁦T18⁩ لمجموعة ⁦pool B⁩",
        )
    ]
    first, last = t - (HOUR + 55 * MIN), t - 11 * MIN
    failing = set(pop.esim_failing)
    members = [s for name in ESIM_SETS for s in pop.sets[name]]
    pinned_first = pop.esim_failing[0]
    pinned_last = pop.sets["esim_defect"][ESIM_DEFECT_FAILURES]  # a healthy defect-cohort code
    for n, subscriber_id in enumerate(members):
        if subscriber_id == pinned_first:
            issued = first
        elif subscriber_id == pinned_last:
            issued = last
        else:
            issued = rng.randint(first + SECOND, last - SECOND)
        sub = pop.subscriber(subscriber_id)
        if subscriber_id in failing:
            fails, completes = rng.randint(1, 3), False
        else:
            fails, completes = (1 if subscriber_id in pop.sibling_failing else 0), True
        events += _activation(
            rng, sub, f"es-{n:04d}", f"SB-{20_000 + n}", issued, fails=fails, completes=completes
        )
    return events


def _silent_inject(pop: Population, t: int) -> list[SentinelEvent]:
    rng = random.Random(f"{SEED}:silent")
    silent = set(pop.silent_ids)
    events: list[SentinelEvent] = []
    for n, subscriber_id in enumerate(pop.sets["silent"]):
        sub = pop.subscriber(subscriber_id)
        charged = t - rng.randint(DAY, 6 * DAY)
        events.append(make_event(f"sl-{n:04d}-c", charged, "charge.applied", sub, amountSar=99))
        if subscriber_id in silent:
            sessions, attach = 0, rng.randint(1, 7)
        else:
            sessions, attach = rng.randint(20, 300), rng.randint(5, 7)
        events.append(
            make_event(
                f"sl-{n:04d}-r",
                t,
                "usage.rollup",
                sub,
                sessions7d=sessions,
                attachDays7d=attach,
                windowStart=t - 7 * DAY,
            )
        )
    return events


def _control_inject(pop: Population, t: int) -> list[SentinelEvent]:
    rng = random.Random(f"{SEED}:control")
    events: list[SentinelEvent] = []
    first, last = t - (HOUR + 55 * MIN), t - 11 * MIN
    for n, subscriber_id in enumerate(pop.sets["control_esim"]):
        sub = pop.subscriber(subscriber_id)
        fails = 1 if subscriber_id in pop.control_failing else 0
        issued = rng.randint(first, last)
        events += _activation(
            rng, sub, f"ct-{n:04d}", f"SB-{31_000 + n}", issued, fails=fails, completes=True
        )
    events += _payments(rng, pop, pop.sets["control_payment"], "ct-pay", 30_000, t)
    return events


def inject_events(pop: Population, defect: DefectId, t: int) -> list[SentinelEvent]:
    """Every event of one planted defect (or the control), back-dated relative to `t`."""
    match defect:
        case "payment":
            return _payment_inject(pop, t)
        case "esim":
            return _esim_inject(pop, t)
        case "silent":
            return _silent_inject(pop, t)
        case "control":
            return _control_inject(pop, t)


def background_batch(pop: Population, n: int, now: int, flows: int) -> list[SentinelEvent]:
    """The n-th tick's healthy flows from the background pool, started in (now - 500, now].

    Follow-ups (orders, downloads, line enables) carry future timestamps: the engine schedules
    them. Event ids `bg-...` keep the feed out of every cohort statistic.
    """
    rng = random.Random(SEED + n)
    pool = pop.sets["background"]
    events: list[SentinelEvent] = []
    for j in range(flows):
        sub = pop.subscriber(rng.choice(pool))
        start = now - rng.randint(0, 499)
        prefix = f"bg-{n:06d}-f{j:02d}"  # the "f" keeps the id under 7 digits in a row
        order_id = f"BG-{(n * 64 + j) % 1_000_000:06d}"
        kind = rng.random()
        if kind < 0.55:
            events.append(make_event(f"{prefix}s", start, "session.started", sub))
        elif kind < 0.80:
            amount = rng.choice((85, 115, 150))
            events.append(
                make_event(f"{prefix}p", start, "payment.captured", sub, order_id, amountSar=amount)
            )
            created = start + rng.randint(SECOND, 5 * SECOND)
            events.append(make_event(f"{prefix}o", created, "order.created", sub, order_id))
        else:
            events.append(make_event(f"{prefix}i", start, "esim.code_issued", sub, order_id))
            done = start + rng.randint(40, 180) * SECOND
            events.append(make_event(f"{prefix}c", done, "esim.download_completed", sub, order_id))
            enabled = done + rng.randint(30, 90) * SECOND
            events.append(make_event(f"{prefix}l", enabled, "line.enabled", sub, order_id))
    return events


def outcome_events(
    pop: Population,
    playbook_id: PlaybookId,
    subscriber_id: str,
    order_id: str | None,
    action_at: int,
    attempt: int,
) -> list[SentinelEvent]:
    """The verify event(s) a playbook action produces under the outcome plan (§12.2), if any.

    Unplanned subscribers always verify on attempt 1. PB-08 (a ledger credit) always lands.
    A verified eSIM re-send is followed by `line.enabled`, so INV-05 stays quiet afterwards.
    """
    sub = pop.subscriber(subscriber_id)
    delay = pop.verify_delay_ms.get(subscriber_id, 1_000)
    at = action_at + delay
    key = f"vf-{sub.index:05d}-{playbook_id}-{attempt}"
    if playbook_id == "PB-08":
        return [make_event(key, at, "credit.issued", sub, amountSar=CREDIT_SAR)]
    if pop.outcomes.get(subscriber_id, 1) != attempt:
        return []
    match playbook_id:
        case "PB-01":
            return [make_event(key, at, "order.created", sub, order_id)]
        case "PB-03":
            rng = random.Random(f"{SEED}:{key}")
            enabled = at + rng.randint(30, 90) * SECOND
            return [
                make_event(key, at, "esim.download_completed", sub, order_id),
                make_event(f"{key}-l", enabled, "line.enabled", sub, order_id),
            ]
        case "PB-02" | "PB-04":
            return [make_event(key, at, "session.started", sub)]
        case "PB-05":
            return [make_event(key, at, "line.enabled", sub, order_id)]
        case "PB-06":
            return [make_event(key, at, "identity.callback", sub, result="success")]
        case "PB-07":
            return [make_event(key, at, "port.submitted", sub)]
        case "PB-09":
            return [make_event(key, at, "notify.sent", sub)]
