"""Keeps the demo's state in a file, so a restart picks up where the demo left off.

`StateFile` reads and writes one JSON document, `{"revision": n, "data": <DemoData>}`. A write
goes to a temporary file in the same folder, is synced to disk, then renamed over the old file, so
a crash leaves either the old state or the new one, never half of one.

`StateWriter` does the writing on its own thread, away from the store's lock. It keeps only the
latest state it was handed: a burst of changes costs one write, not one each.
"""

import json
import logging
import os
import tempfile
import threading
import time
from contextlib import suppress
from pathlib import Path

from pydantic import ValidationError

from app.domain.types import DemoData
from app.logs import fields
from app.store import Versioned

logger = logging.getLogger(__name__)


class _Unreadable(ValueError):
    pass


class StateFile:
    def __init__(self, path: Path) -> None:
        self.path = path

    def load(self) -> Versioned | None:
        """The saved state, or None to start fresh: when there is no file, or when it can't be
        read as a state, in which case it is moved aside for a person to look at."""
        try:
            raw = self.path.read_bytes()
        except FileNotFoundError:
            return None
        try:
            return _parse(raw)
        except _Unreadable as error:
            aside = self._move_aside()
            # Never the error's text: a validation error quotes the file, names and phones too.
            logger.warning(
                "state file is unreadable; starting fresh",
                extra=fields(path=self.path, moved_to=aside, reason=str(error)),
            )
            return None

    def write(self, state: Versioned) -> None:
        """Replaces the file with `state` atomically. On failure the old file stays as it was."""
        payload = b'{"revision":%d,"data":%s}' % (
            state.revision,
            state.data.model_dump_json(by_alias=True, exclude_none=True).encode(),
        )
        folder = self.path.parent
        folder.mkdir(parents=True, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=folder, prefix=f".{self.path.name}.", suffix=".tmp")
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(payload)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, self.path)
        except BaseException:
            with suppress(FileNotFoundError):
                os.unlink(tmp)
            raise
        _sync_folder(folder)

    def _move_aside(self) -> Path:
        stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
        aside = self.path.with_name(f"{self.path.name}.corrupt-{stamp}-{time.time_ns() % 10**9}")
        os.replace(self.path, aside)
        return aside


def _parse(raw: bytes) -> Versioned:
    try:
        doc = json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise _Unreadable("not JSON") from error
    if not isinstance(doc, dict) or "data" not in doc:
        raise _Unreadable("not a saved state")
    revision = doc.get("revision")
    if type(revision) is not int or revision < 1:
        raise _Unreadable("revision must be a whole number from 1")
    try:
        data = DemoData.model_validate(doc["data"])
    except ValidationError as error:
        raise _Unreadable("data is not a demo state") from error
    return Versioned(data, revision)


def _sync_folder(folder: Path) -> None:
    """Makes the rename itself durable. Not every platform can open a folder; that's fine."""
    try:
        fd = os.open(folder, os.O_RDONLY)
    except OSError:
        return
    try:
        os.fsync(fd)
    except OSError:
        pass
    finally:
        os.close(fd)


class StateWriter:
    """Writes the latest submitted state on a background thread. `submit` never blocks on disk,
    so the store can call it while holding its lock."""

    def __init__(self, file: StateFile) -> None:
        self._file = file
        self._wake = threading.Condition()
        self._pending: Versioned | None = None
        self._closing = False
        self._busy = False
        self._thread: threading.Thread | None = None

    @property
    def busy(self) -> bool:
        """True while a write is under way."""
        with self._wake:
            return self._busy

    def submit(self, state: Versioned) -> None:
        with self._wake:
            self._pending = state
            self._wake.notify()

    def start(self) -> None:
        self._thread = threading.Thread(target=self._run, name="state-writer", daemon=True)
        self._thread.start()

    def close(self) -> None:
        """Writes whatever is still pending, then stops the thread."""
        with self._wake:
            self._closing = True
            self._wake.notify()
        if self._thread is not None:
            self._thread.join()
            self._thread = None
        self._write_pending()

    def _run(self) -> None:
        while True:
            with self._wake:
                while self._pending is None and not self._closing:
                    self._wake.wait()
                if self._pending is None:
                    return
            self._write_pending()

    def _write_pending(self) -> None:
        with self._wake:
            state, self._pending = self._pending, None
            if state is None:
                return
            self._busy = True
        try:
            self._file.write(state)
        except Exception:
            logger.exception("state write failed", extra=fields(revision=state.revision))
        finally:
            with self._wake:
                self._busy = False
