import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from check_component_tests import find_missing_tests, load_exempt_patterns


def test_backend_module_without_test_is_reported():
    changed = ["backend/app/billing.py"]
    assert find_missing_tests(changed, set(changed), []) == ["backend/app/billing.py"]


def test_backend_module_with_test_anywhere_under_tests_passes():
    changed = ["backend/app/services/billing.py"]
    files = {*changed, "backend/tests/services/test_billing.py"}
    assert find_missing_tests(changed, files, []) == []


def test_backend_test_with_wrong_name_does_not_count():
    changed = ["backend/app/billing.py"]
    files = {*changed, "backend/tests/test_payments.py"}
    assert find_missing_tests(changed, files, []) == ["backend/app/billing.py"]


def test_backend_test_files_themselves_are_not_checked():
    changed = ["backend/tests/test_billing.py", "backend/app/test_helpers.py"]
    assert find_missing_tests(changed, set(changed), []) == []


def test_frontend_component_without_test_is_reported():
    changed = ["frontend/src/components/ChatBox.tsx"]
    assert find_missing_tests(changed, set(changed), []) == [
        "frontend/src/components/ChatBox.tsx"
    ]


def test_frontend_component_with_sibling_test_passes():
    changed = ["frontend/src/components/ChatBox.tsx"]
    files = {*changed, "frontend/src/components/ChatBox.test.tsx"}
    assert find_missing_tests(changed, files, []) == []


def test_frontend_component_with_spec_in_dunder_tests_passes():
    changed = ["frontend/src/lib/format.ts"]
    files = {*changed, "frontend/src/lib/__tests__/format.spec.ts"}
    assert find_missing_tests(changed, files, []) == []


def test_frontend_type_declarations_and_test_files_are_not_checked():
    changed = ["frontend/src/types.d.ts", "frontend/src/components/ChatBox.test.tsx"]
    assert find_missing_tests(changed, set(changed), []) == []


def test_files_outside_backend_and_frontend_are_ignored():
    changed = [
        "README.md",
        "scripts/check_component_tests.py",
        ".github/workflows/ci.yml",
    ]
    assert find_missing_tests(changed, set(changed), []) == []


def test_non_source_files_in_app_folders_are_ignored():
    changed = ["backend/pyproject.toml", "frontend/src/app/globals.css"]
    assert find_missing_tests(changed, set(changed), []) == []


def test_exempt_patterns_match_across_folders():
    changed = ["backend/app/__init__.py", "frontend/src/app/dashboard/layout.tsx"]
    patterns = ["*/__init__.py", "*/layout.tsx"]
    assert find_missing_tests(changed, set(changed), patterns) == []


def test_results_are_sorted_and_deduplicated():
    changed = ["backend/app/z.py", "backend/app/a.py", "backend/app/z.py"]
    assert find_missing_tests(changed, set(changed), []) == [
        "backend/app/a.py",
        "backend/app/z.py",
    ]


def test_load_exempt_patterns_skips_comments_and_blank_lines(tmp_path):
    exempt_file = tmp_path / "test-exempt.txt"
    exempt_file.write_text("# comment\n\n*/__init__.py\n  */conftest.py  \n")
    assert load_exempt_patterns(exempt_file) == ["*/__init__.py", "*/conftest.py"]


def test_load_exempt_patterns_missing_file_returns_empty(tmp_path):
    assert load_exempt_patterns(tmp_path / "nope.txt") == []
