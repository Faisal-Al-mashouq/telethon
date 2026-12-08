import pytest
from pydantic import ValidationError

from app.domain.types import Localized, dump
from app.sentinel.models import (
    COHORT_DIMS,
    DIM_APN_PROFILE,
    DIM_DEVICE_MODEL,
    DIM_ESIM_VENDOR,
    DIM_FIRMWARE,
    DIM_PAYMENT_ROUTE,
    DIM_PLAN_FAMILY,
    SOOB_APPROVERS,
    ApproveRequest,
    IngestRequest,
    InjectRequest,
    NotificationPreview,
    PreCase,
    Remediation,
    SentinelEvent,
    SentinelMetrics,
    Signal,
    Triangulation,
)

SUB = "3fa2c1d09b7e4a55"


def event(**overrides: object) -> dict[str, object]:
    base: dict[str, object] = {
        "eventId": "ev-9f2c",
        "ts": 1_765_267_200_000,
        "type": "payment.captured",
        "subscriberId": SUB,
        "msisdnMasked": "+966 5• ••• ••31",
        "orderId": "SB-88213",
        "aggregatorId": "sahab",
        "paymentRoute": "Card · PSP-2",
        "payload": {"amountSar": 115},
    }
    base.update(overrides)
    return base


def test_event_reads_camel_case_and_writes_it_back() -> None:
    parsed = SentinelEvent.model_validate(event())
    assert parsed.subscriber_id == SUB
    assert parsed.payment_route == "Card · PSP-2"
    assert dump(parsed) == event()


def test_cohort_dimension_keys_are_camel_case_constants() -> None:
    assert (
        DIM_DEVICE_MODEL,
        DIM_FIRMWARE,
        DIM_ESIM_VENDOR,
        DIM_PAYMENT_ROUTE,
        DIM_PLAN_FAMILY,
        DIM_APN_PROFILE,
    ) == ("deviceModel", "firmware", "esimVendor", "paymentRoute", "planFamily", "apnProfile")
    assert len(COHORT_DIMS) == 6


def test_unknown_event_type_is_refused() -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(type="payment.refunded"))


@pytest.mark.parametrize("event_id", ["", "x" * 65])
def test_event_id_must_be_1_to_64_chars(event_id: str) -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(eventId=event_id))


@pytest.mark.parametrize(
    "key", ["msisdn", "phone", "name", "email", "text", "body", "message", "content", "lat", "lon"]
)
def test_payload_keys_that_carry_personal_data_or_content_are_refused(key: str) -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(payload={key: "x"}))


def test_payload_location_key_is_refused_whatever_its_case() -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(payload={"Location": "RUH"}))


def test_a_phone_number_hidden_under_another_payload_key_is_refused() -> None:
    with pytest.raises(ValidationError, match="digits"):
        SentinelEvent.model_validate(event(payload={"ref": "0551234567"}))


def test_arabic_indic_digit_runs_are_refused_too() -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(payload={"ref": "٠٥٥١٢٣٤٥٦٧"}))


def test_short_digit_runs_and_numbers_are_allowed_in_the_payload() -> None:
    parsed = SentinelEvent.model_validate(
        event(payload={"version": "2026.12.09-1", "windowStart": 1_765_267_200_000})
    )
    assert parsed.payload["windowStart"] == 1_765_267_200_000


@pytest.mark.parametrize(
    "ref", ["055 123 4567", "+966-55-123-4567", "(055) 123-4567", "+966 55 123 4567"]
)
def test_a_phone_number_with_separators_is_refused(ref: str) -> None:
    with pytest.raises(ValidationError, match="digits"):
        SentinelEvent.model_validate(event(payload={"ref": ref}))


def test_numbers_in_a_sentence_are_not_a_phone_number() -> None:
    parsed = SentinelEvent.model_validate(
        event(payload={"summaryEn": "rolled out to 120 of 4500 lines, version 2026.12.09-1"})
    )
    assert str(parsed.payload["summaryEn"]).startswith("rolled out")


@pytest.mark.parametrize(
    "field",
    [
        "deviceModel",
        "firmware",
        "region",
        "planFamily",
        "apnProfile",
        "paymentRoute",
        "esimVendor",
        "aggregatorId",
    ],
)
@pytest.mark.parametrize("value", ["0551234567", "call me 055 123 4567"])
def test_a_phone_number_in_any_free_text_field_is_refused(field: str, value: str) -> None:
    with pytest.raises(ValidationError, match="digits"):
        SentinelEvent.model_validate(event(**{field: value}))


@pytest.mark.parametrize("cell", ["24.7136,46.6753", "0551234567", "near the mall", "ruh-07"])
def test_cell_id_must_be_a_cell_id_not_coordinates(cell: str) -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(cellId=cell))


def test_a_cell_id_is_allowed() -> None:
    assert SentinelEvent.model_validate(event(cellId="RUH-07")).cell_id == "RUH-07"


@pytest.mark.parametrize("key", ["msisdnRaw", "customerPhone", "emailAddress", "fullName"])
def test_payload_keys_that_contain_a_personal_data_word_are_refused(key: str) -> None:
    with pytest.raises(ValidationError, match="not allowed"):
        SentinelEvent.model_validate(event(payload={key: "x"}))


def test_order_id_with_seven_digits_is_refused() -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(orderId="SB-5512345"))


def test_payload_over_16_keys_is_refused() -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(payload={f"k{i}": i for i in range(17)}))


@pytest.mark.parametrize("value", ["3FA2C1D09B7E4A55", "3fa2c1d09b7e4a5", "0551234567"])
def test_subscriber_id_and_eid_must_be_16_lowercase_hex(value: str) -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(subscriberId=value))
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(eid=value))


@pytest.mark.parametrize(
    "value",
    [
        "+966 5512 ••31",  # 4 digits in a row
        "+966 55 123 45 67",  # a full number with spaces
        "05-512-345-67",  # a full number with dashes
        "+966 55•12•345•67",  # every digit shown, bullets only between them
        "+966 551 234 567",  # no mask character at all
        "+966 5• ••• •731",  # 7 digits shown: too many to be masked
    ],
)
def test_masked_msisdn_must_hide_the_number(value: str) -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(msisdnMasked=value))


@pytest.mark.parametrize("value", ["+966 5• ••• ••31", "+966 5* *** **31", "05xx xxx x31"])
def test_masked_msisdn_in_the_masked_shape_is_accepted(value: str) -> None:
    assert SentinelEvent.model_validate(event(msisdnMasked=value)).msisdn_masked == value


def test_event_id_must_not_be_a_phone_number() -> None:
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(eventId="0551234567"))
    with pytest.raises(ValidationError):
        SentinelEvent.model_validate(event(eventId="ev-055 123 4567"))


def test_ingest_takes_1_to_200_events() -> None:
    assert len(IngestRequest.model_validate({"events": [event()]}).events) == 1
    with pytest.raises(ValidationError):
        IngestRequest.model_validate({"events": []})
    with pytest.raises(ValidationError):
        IngestRequest.model_validate({"events": [event(eventId=f"e{i}") for i in range(201)]})


@pytest.mark.parametrize("person", sorted(SOOB_APPROVERS))
def test_soob_staff_can_approve(person: str) -> None:
    assert ApproveRequest.model_validate({"approvedBy": person}).approved_by == person


@pytest.mark.parametrize(
    "person", ["l0", "l1", "nova-agent", "caserelay", "sentinel", "nova-ops", "rawabi-ops", "x"]
)
def test_machines_and_partner_staff_cannot_approve(person: str) -> None:
    with pytest.raises(ValidationError):
        ApproveRequest.model_validate({"approvedBy": person})


def test_approvers_are_soob_humans_in_the_content() -> None:
    from app.domain.content import content

    people = content().people
    assert all(people[p].kind == "human" for p in SOOB_APPROVERS)


def test_inject_knows_the_four_defects() -> None:
    for defect in ("payment", "esim", "silent", "control"):
        assert InjectRequest.model_validate({"defect": defect}).defect == defect
    with pytest.raises(ValidationError):
        InjectRequest.model_validate({"defect": "outage"})


def test_metrics_leave_absent_fields_out_of_the_json() -> None:
    metrics = SentinelMetrics(contacts_deflected=0, prevented_value_sar=0, affected_customers=0)
    assert dump(metrics) == {"contactsDeflected": 0, "preventedValueSar": 0, "affectedCustomers": 0}
    metrics.detection_p50_ms = 380
    assert dump(metrics)["detectionP50Ms"] == 380


def test_triangulation_and_remediation_serialise_in_camel_case() -> None:
    tri = Triangulation(
        cell=Signal(state="na"),
        cohort=Signal(state="high", value=0.18, baseline=0.02, n=1733, z=47.6),
        line=Signal(state="normal", isolated=0, n=312),
        apn_reject=False,
        row=2,
    )
    assert dump(tri)["apnReject"] is False
    assert dump(tri)["cell"] == {"state": "na"}
    rem = Remediation(playbook_ids=["PB-03"], state="awaiting_approval", total=312, pending=312)
    assert dump(rem)["playbookIds"] == ["PB-03"]
    assert dump(rem)["approvalReasons"] == []


def test_notification_preview_counts_by_language() -> None:
    preview = NotificationPreview(
        fixed=Localized(en="a", ar="b"), fixing=Localized(en="c", ar="d"), by_language={"ar": 2}
    )
    assert dump(preview)["byLanguage"] == {"ar": 2}
    assert dump(preview)["sent"] == {"fixed": 0, "fixing": 0}
    assert dump(preview)["sentByLanguage"] == {"fixed": {}, "fixing": {}}


def test_precase_summary_drops_the_detail_fields() -> None:
    pc = PreCase(
        id="pc_00001",
        rule_id="INV-01",
        subscriber_id=SUB,
        msisdn_masked="+966 5• ••• ••31",
        language="ar",
        aggregator_id="sahab",
        cohort_key="Card · PSP-2",
        severity=3,
        first_event_at=1,
        breach_at=2,
        detected_at=3,
        latency_ms=1,
        evidence=[],
        owner="soob",
        basis="cohort",
        confidence=0.6,
        status="open",
    )
    summary = dump(pc.summary())
    assert summary["ruleId"] == "INV-01"
    assert "evidence" not in summary
    assert "language" not in summary
