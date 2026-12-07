import json
import logging
import os
import threading
import time
from collections.abc import Callable
from pathlib import Path

import pytest

from app.domain import engine
from app.domain.commands import TriggerCommand, run_command
from app.domain.types import DemoData, dump
from app.persistence import StateFile, StateWriter
from app.store import Versioned

T0 = 1_760_000_000_000


def state(revision: int = 1, scenarios: int = 0) -> Versioned:
    data = engine.create_initial_data(T0)
    for _ in range(scenarios):
        data = run_command(data, TriggerCommand(scenario_id=1), T0)
    return Versioned(data, revision)


def saved(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def wait_for(condition: Callable[[], object], timeout: float = 5) -> bool:
    deadline = time.monotonic() + timeout
    while not condition():
        if time.monotonic() > deadline:
            return False
        time.sleep(0.01)
    return True


# ---------------------------------------------------------------- StateFile


def test_a_missing_file_means_start_fresh(tmp_path: Path) -> None:
    assert StateFile(tmp_path / "state.json").load() is None


def test_a_written_state_reads_back_with_its_revision(tmp_path: Path) -> None:
    file = StateFile(tmp_path / "state.json")
    written = state(revision=12, scenarios=2)

    file.write(written)
    loaded = file.load()

    assert loaded is not None
    assert loaded.revision == 12
    assert dump(loaded.data) == dump(written.data)
    assert saved(tmp_path / "state.json")["revision"] == 12


def test_writing_creates_the_folder(tmp_path: Path) -> None:
    file = StateFile(tmp_path / "var" / "nested" / "state.json")

    file.write(state())

    assert file.load() is not None


@pytest.mark.parametrize(
    "content",
    [
        "{not json",
        "[]",
        '{"revision": 3}',
        '{"revision": 0, "data": {}}',
        '{"revision": true, "data": {}}',
        '{"revision": 3, "data": {"cases": "nope"}}',
        "\udcff",
    ],
)
def test_a_corrupt_file_is_moved_aside_with_a_warning(
    tmp_path: Path, content: str, caplog: pytest.LogCaptureFixture
) -> None:
    path = tmp_path / "state.json"
    path.write_bytes(content.encode("utf-8", errors="surrogateescape"))

    with caplog.at_level(logging.WARNING, logger="app.persistence"):
        assert StateFile(path).load() is None

    assert not path.exists()
    (aside,) = tmp_path.glob("state.json.corrupt-*")
    assert aside.read_bytes() == content.encode("utf-8", errors="surrogateescape")
    assert "state file is unreadable" in caplog.text


def test_the_corrupt_file_warning_never_quotes_the_file(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    path = tmp_path / "state.json"
    bad = dump(state().data)
    bad["customers"] = {"x": {"name": "Hana Yousef Private", "phone": 5}}
    path.write_text(json.dumps({"revision": 2, "data": bad}), encoding="utf-8")

    with caplog.at_level(logging.WARNING, logger="app.persistence"):
        assert StateFile(path).load() is None

    assert "Hana" not in caplog.text


def test_a_failed_write_keeps_the_old_file_and_leaves_no_partial_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "state.json"
    file = StateFile(path)
    file.write(state(revision=1))
    before = path.read_bytes()

    def broken_replace(src: str, dst: str) -> None:
        raise OSError("disk full")

    monkeypatch.setattr(os, "replace", broken_replace)
    with pytest.raises(OSError, match="disk full"):
        file.write(state(revision=2, scenarios=1))

    assert path.read_bytes() == before
    assert sorted(p.name for p in tmp_path.iterdir()) == ["state.json"]


def test_a_write_syncs_the_data_before_it_replaces_the_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "state.json"
    events: list[str] = []
    real_fsync, real_replace = os.fsync, os.replace

    def fsync(fd: int) -> None:
        events.append("fsync")
        real_fsync(fd)

    def replace(src: str, dst: str) -> None:
        assert Path(src).parent == path.parent  # same folder, so the rename is atomic
        events.append("replace")
        real_replace(src, dst)

    monkeypatch.setattr(os, "fsync", fsync)
    monkeypatch.setattr(os, "replace", replace)
    StateFile(path).write(state())

    assert events[:2] == ["fsync", "replace"]
    assert sorted(p.name for p in tmp_path.iterdir()) == ["state.json"]


# ---------------------------------------------------------------- StateWriter


def test_the_writer_writes_in_the_background(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    writer = StateWriter(StateFile(path))
    writer.start()
    try:
        writer.submit(state(revision=4))

        assert wait_for(lambda: path.exists() and saved(path)["revision"] == 4)
    finally:
        writer.close()


def test_the_writer_only_writes_the_latest_state(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "state.json"
    file = StateFile(path)
    written: list[int] = []
    gate = threading.Event()
    real_write = file.write

    def slow_write(s: Versioned) -> None:
        gate.wait(5)
        written.append(s.revision)
        real_write(s)

    monkeypatch.setattr(file, "write", slow_write)
    writer = StateWriter(file)
    writer.start()
    writer.submit(state(revision=1))
    assert wait_for(lambda: writer.busy)
    for revision in range(2, 10):
        writer.submit(state(revision=revision))
    gate.set()
    writer.close()

    assert written == [1, 9]
    assert saved(path)["revision"] == 9


def test_closing_flushes_the_pending_state(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    writer = StateWriter(StateFile(path))

    writer.submit(state(revision=3))
    writer.close()

    assert saved(path)["revision"] == 3


def test_a_failing_write_is_logged_and_the_next_one_still_runs(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    path = tmp_path / "state.json"
    file = StateFile(path)
    real_write = file.write
    calls: list[int] = []

    def flaky(s: Versioned) -> None:
        calls.append(s.revision)
        if len(calls) == 1:
            raise OSError("disk full")
        real_write(s)

    monkeypatch.setattr(file, "write", flaky)
    writer = StateWriter(file)
    writer.start()
    with caplog.at_level(logging.ERROR, logger="app.persistence"):
        writer.submit(state(revision=1))
        assert wait_for(lambda: calls == [1])
        writer.submit(state(revision=2))
        writer.close()

    assert saved(path)["revision"] == 2
    assert "state write failed" in caplog.text


def test_loaded_data_is_a_demo_state(tmp_path: Path) -> None:
    file = StateFile(tmp_path / "state.json")
    file.write(state(revision=2))

    loaded = file.load()

    assert loaded is not None
    assert isinstance(loaded.data, DemoData)
