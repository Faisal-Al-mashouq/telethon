"""Fail when a changed backend/frontend source file has no dedicated unit test.

Backend:  backend/<any>/<name>.py   needs backend/tests/<any>/test_<name>.py
Frontend: frontend/<dir>/<Name>.tsx needs <dir>/<Name>.test.tsx or .spec, either next to it
          or in <dir>/__tests__/ (any of .ts/.tsx/.js/.jsx).

Exemptions live in .github/test-exempt.txt (fnmatch patterns; * matches across folders).

Usage: python3 scripts/check_component_tests.py [--base origin/main]
"""

import argparse
import subprocess
import sys
from fnmatch import fnmatch
from pathlib import Path, PurePosixPath

FRONTEND_EXTS = (".ts", ".tsx", ".js", ".jsx")
DEFAULT_EXEMPT_FILE = Path(".github/test-exempt.txt")


def load_exempt_patterns(path: Path) -> list[str]:
    if not path.exists():
        return []
    lines = (line.strip() for line in path.read_text().splitlines())
    return [line for line in lines if line and not line.startswith("#")]


def _needs_test(path: PurePosixPath) -> bool:
    name = path.name
    if path.parts[0] == "backend":
        return (
            path.suffix == ".py"
            and "tests" not in path.parts
            and not name.startswith("test_")
        )
    if path.parts[0] == "frontend":
        is_test = ".test." in name or ".spec." in name or "__tests__" in path.parts
        return (
            path.suffix in FRONTEND_EXTS and not name.endswith(".d.ts") and not is_test
        )
    return False


def _has_test(path: PurePosixPath, all_files: set[str]) -> bool:
    if path.parts[0] == "backend":
        return any(
            PurePosixPath(f).name == f"test_{path.stem}.py"
            and f.startswith("backend/tests/")
            for f in all_files
        )
    candidates = (
        f"{folder}/{path.stem}.{kind}{ext}"
        for folder in (path.parent, path.parent / "__tests__")
        for kind in ("test", "spec")
        for ext in FRONTEND_EXTS
    )
    return any(c in all_files for c in candidates)


def find_missing_tests(
    changed: list[str], all_files: set[str], exempt: list[str]
) -> list[str]:
    missing = {
        f
        for f in changed
        if _needs_test(PurePosixPath(f))
        and not any(fnmatch(f, pattern) for pattern in exempt)
        and not _has_test(PurePosixPath(f), all_files)
    }
    return sorted(missing)


def _git_lines(*args: str) -> list[str]:
    out = subprocess.run(
        ["git", *args], check=True, capture_output=True, text=True
    ).stdout
    return [line for line in out.splitlines() if line]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--base", default="origin/main", help="branch to diff against")
    args = parser.parse_args()

    changed = _git_lines(
        "diff", "--name-only", "--diff-filter=ACMR", f"{args.base}...HEAD"
    )
    all_files = set(_git_lines("ls-files"))
    missing = find_missing_tests(
        changed, all_files, load_exempt_patterns(DEFAULT_EXEMPT_FILE)
    )

    if not missing:
        print(
            f"OK: every changed component has a dedicated test ({len(changed)} files changed)."
        )
        return 0
    print(
        "These changed files have no dedicated unit test (see Testing rules in CLAUDE.md):"
    )
    for f in missing:
        print(f"  - {f}")
    print(
        f"Add a test, or if the file genuinely needs none, add a pattern to {DEFAULT_EXEMPT_FILE}."
    )
    return 1


if __name__ == "__main__":
    sys.exit(main())
