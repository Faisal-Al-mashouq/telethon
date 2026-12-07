import logging
import sys
from collections.abc import Iterator

import pytest

from app.logs import KeyValueFormatter, configure_logging, fields, fields_of


def record(
    msg: str, extra: dict[str, dict[str, object]] | None = None, *, level: int = logging.INFO
) -> logging.LogRecord:
    rec = logging.LogRecord("app.test", level, __file__, 1, msg, None, None)
    for key, value in (extra or {}).items():
        setattr(rec, key, value)
    return rec


def test_a_line_has_time_level_logger_message_and_fields() -> None:
    rec = record("command", fields(type="approve", case_id="CR-1", count=3))

    line = KeyValueFormatter().format(rec)

    assert line.startswith("ts=")
    assert " level=INFO logger=app.test msg=command type=approve case_id=CR-1 count=3" in line


@pytest.mark.parametrize(
    ("value", "rendered"),
    [
        ("two words", '"two words"'),
        ('say "hi"', '"say \\"hi\\""'),
        ("a=b", '"a=b"'),
        ("", '""'),
        (None, "null"),
        (True, "true"),
        ("line\nbreak", '"line\\nbreak"'),
    ],
)
def test_values_that_need_it_are_quoted(value: object, rendered: str) -> None:
    line = KeyValueFormatter().format(record("m", fields(v=value)))

    assert line.endswith(f" v={rendered}")


def test_fields_of_reads_back_what_fields_attached() -> None:
    assert fields_of(record("m", fields(case_id="CR-1"))) == {"case_id": "CR-1"}
    assert fields_of(record("plain")) == {}


def test_a_traceback_stays_on_one_line() -> None:
    try:
        raise RuntimeError("boom")
    except RuntimeError:
        rec = record("failed", level=logging.ERROR)
        rec.exc_info = sys.exc_info()

    line = KeyValueFormatter().format(rec)

    assert "\n" not in line
    assert "exc=" in line
    assert "RuntimeError: boom" in line


@pytest.fixture
def restore_logging() -> Iterator[None]:
    root = logging.getLogger()
    saved = (root.level, list(root.handlers))
    uvicorn = {
        name: (lg.handlers[:], lg.propagate)
        for name in ("uvicorn", "uvicorn.error", "uvicorn.access")
        for lg in [logging.getLogger(name)]
    }
    yield
    root.setLevel(saved[0])
    root.handlers[:] = saved[1]
    for name, (handlers, propagate) in uvicorn.items():
        lg = logging.getLogger(name)
        lg.handlers[:] = handlers
        lg.propagate = propagate


@pytest.mark.usefixtures("restore_logging")
def test_configuring_sets_the_level_and_one_key_value_handler() -> None:
    configure_logging("DEBUG")
    configure_logging("WARNING")

    root = logging.getLogger()
    ours = [h for h in root.handlers if isinstance(h.formatter, KeyValueFormatter)]
    assert root.level == logging.WARNING
    assert len(ours) == 1


@pytest.mark.usefixtures("restore_logging")
def test_uvicorns_logs_use_the_same_format() -> None:
    logging.getLogger("uvicorn.access").addHandler(logging.NullHandler())
    logging.getLogger("uvicorn.access").propagate = False

    configure_logging("INFO")

    for name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        lg = logging.getLogger(name)
        assert (lg.handlers, lg.propagate) == ([], True)
