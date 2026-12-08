"""scripts/demo.ps1's refusals and its start plan, without starting anything.

Skipped where there is no PowerShell (CI runs Linux); the stage laptop runs them."""

import shutil
import socket
import subprocess
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "demo.ps1"
SHELL = shutil.which("pwsh") or shutil.which("powershell")

pytestmark = pytest.mark.skipif(SHELL is None, reason="needs PowerShell")


def run(*args: str, state_dir: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [
            SHELL or "",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(SCRIPT),
            *args,
        ]
        + ["-StateDir", str(state_dir)],
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def test_the_script_is_ascii_so_windows_powershell_reads_it() -> None:
    SCRIPT.read_bytes().decode("ascii")


def test_an_unknown_command_prints_the_usage_and_fails(tmp_path: Path) -> None:
    result = run("launch", state_dir=tmp_path)
    assert result.returncode == 1
    assert "usage: demo.ps1 <start|stop|reset|preflight>" in result.stdout


def test_start_plans_a_keyless_backend_and_a_production_front_end(
    tmp_path: Path,
) -> None:
    web, api = free_port(), free_port()
    result = run(
        "start", "-Port", str(web), "-ApiPort", str(api), "-DryRun", state_dir=tmp_path
    )
    assert result.returncode == 0, result.stdout + result.stderr
    out = result.stdout
    assert f"FRONTEND_ORIGIN=http://localhost:{web},http://127.0.0.1:{web}" in out
    assert "STREAM_MAX_SECONDS=1800" in out
    assert "SENTINEL_COST_PER_CONTACT_SAR=6.59" in out
    assert "L0_API_KEY=(empty: keyless)" in out
    assert f"NEXT_PUBLIC_CASERELAY_API_URL=http://127.0.0.1:{api}" in out
    assert "CASERELAY_COMMIT=" in out and "NEXT_PUBLIC_BUILD_SHA=" in out
    assert "dry run: nothing started." in out
    assert not (tmp_path / "demo.pids").exists()


def test_start_takes_another_cost_per_contact(tmp_path: Path) -> None:
    web, api = free_port(), free_port()
    result = run(
        "start",
        "-Port",
        str(web),
        "-ApiPort",
        str(api),
        "-CostPerContact",
        "11",
        "-DryRun",
        state_dir=tmp_path,
    )
    assert "SENTINEL_COST_PER_CONTACT_SAR=11" in result.stdout


def test_start_refuses_a_busy_port(tmp_path: Path) -> None:
    with socket.socket() as busy:
        busy.bind(("0.0.0.0", 0))
        busy.listen()
        port = busy.getsockname()[1]
        result = run(
            "start",
            "-Port",
            str(port),
            "-ApiPort",
            str(free_port()),
            "-DryRun",
            state_dir=tmp_path,
        )
    assert result.returncode == 1
    assert f"port {port} is busy" in result.stdout


def test_start_refuses_another_stacks_port_without_force(tmp_path: Path) -> None:
    result = run(
        "start",
        "-Port",
        "3100",
        "-ApiPort",
        str(free_port()),
        "-DryRun",
        state_dir=tmp_path,
    )
    assert result.returncode == 1
    assert "port 3100 belongs to another stack" in result.stdout


def test_start_refuses_one_port_for_both(tmp_path: Path) -> None:
    port = str(free_port())
    result = run(
        "start", "-Port", port, "-ApiPort", port, "-DryRun", state_dir=tmp_path
    )
    assert result.returncode == 1
    assert "need different ports" in result.stdout


def test_stop_with_nothing_started_is_a_no_op(tmp_path: Path) -> None:
    result = run("stop", state_dir=tmp_path)
    assert result.returncode == 0
    assert "Nothing to stop" in result.stdout


def test_reset_says_so_when_the_backend_is_down(tmp_path: Path) -> None:
    result = run("reset", "-ApiPort", str(free_port()), state_dir=tmp_path)
    assert result.returncode == 1
    assert "is not reachable" in result.stdout


def test_reset_uses_the_ports_start_saved(tmp_path: Path) -> None:
    api = free_port()
    (tmp_path / "demo.ports").write_text(f'{{"port": {free_port()}, "apiPort": {api}}}')
    result = run("reset", state_dir=tmp_path)
    assert result.returncode == 1
    assert f"http://127.0.0.1:{api} is not reachable" in result.stdout
