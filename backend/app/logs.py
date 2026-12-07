"""One log format for the whole process: a single `key=value` line per record.

    ts=2026-12-07T12:00:00.123Z level=INFO logger=app.routes.demo msg=command type=approve

Structured values go in `extra=fields(...)`. Never put a customer's name, phone or free text in one:
log ids, counts and outcomes only. A traceback is folded into one quoted `exc=` value.
"""

import json
import logging
import sys
import time

_UVICORN_LOGGERS = ("uvicorn", "uvicorn.error", "uvicorn.access")


def fields(**values: object) -> dict[str, dict[str, object]]:
    """`logger.info("msg", extra=fields(case_id=...))`."""
    return {"fields": values}


def _value(value: object) -> str:
    if value is None or isinstance(value, bool):
        return json.dumps(value)
    text = str(value)
    if text and text.isprintable() and not any(c in text for c in ' "=\\'):
        return text
    return json.dumps(text, ensure_ascii=False)


def fields_of(record: logging.LogRecord) -> dict[str, object]:
    """The values a record was logged with through `fields`, or {} if none."""
    values = getattr(record, "fields", None)
    return dict(values) if isinstance(values, dict) else {}


class KeyValueFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        ts = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(record.created))
        pairs: list[tuple[str, object]] = [
            ("ts", f"{ts}.{int(record.msecs):03d}Z"),
            ("level", record.levelname),
            ("logger", record.name),
            ("msg", record.getMessage()),
        ]
        pairs.extend(fields_of(record).items())
        if record.exc_info:
            pairs.append(("exc", self.formatException(record.exc_info)))
        return " ".join(f"{key}={_value(value)}" for key, value in pairs)


class _StderrHandler(logging.Handler):
    """Writes to whatever `sys.stderr` is at the time, so a replaced stream is never stale."""

    def emit(self, record: logging.LogRecord) -> None:
        try:
            sys.stderr.write(self.format(record) + "\n")
            sys.stderr.flush()
        except Exception:
            self.handleError(record)


def configure_logging(level: str) -> None:
    """Routes every logger, uvicorn's included, through one key=value handler on the root logger.
    Safe to call again: it replaces its own handler rather than adding another."""
    root = logging.getLogger()
    for handler in [h for h in root.handlers if isinstance(h, _StderrHandler)]:
        root.removeHandler(handler)
    handler = _StderrHandler()
    handler.setFormatter(KeyValueFormatter())
    root.addHandler(handler)
    root.setLevel(level)
    for name in _UVICORN_LOGGERS:
        logger = logging.getLogger(name)
        logger.handlers.clear()
        logger.propagate = True
