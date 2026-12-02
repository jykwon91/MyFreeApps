"""The checks that every test looking a stored client error report up by its text uses ``scrub_proof_marker``."""
from __future__ import annotations

import textwrap
from pathlib import Path

import pytest

from tests.client_error_marker_source import (
    e2e_lookup_specs,
    e2e_marker_prefixes,
    e2e_marker_problems,
    python_lookup_files,
    python_marker_problems,
)

# --- Python ---

GOOD_SAME_FUNCTION = '''
from platform_shared.testing.scrub_proof_marker import scrub_proof_marker

async def test_it():
    marker = scrub_proof_marker("serve-only")
    await post({"message": marker})
    select(ClientErrorReport.user_id).where(ClientErrorReport.message == marker)
'''

GOOD_OTHER_SPELLINGS = '''
def test_it():
    marker = scrub_proof_marker("audit-skip")
    select(ClientErrorReport).where(ClientErrorReport.message.contains(marker))
    select(ClientErrorReport).where(ClientErrorReport.message.like(marker))
    select(ClientErrorReport).where(marker == ClientErrorReport.message)
'''


@pytest.mark.parametrize("source", [GOOD_SAME_FUNCTION, GOOD_OTHER_SPELLINGS])
def test_a_lookup_by_a_scrub_proof_marker_passes(source: str) -> None:
    assert python_marker_problems(source) == []


@pytest.mark.parametrize(
    ("lookup", "assignment"),
    [
        ("ClientErrorReport.message == marker", 'marker = f"x-{uuid.uuid4()}"'),
        ("ClientErrorReport.message==marker", 'marker = f"x-{uuid.uuid4()}"'),
        ("ClientErrorReport.message.contains(marker)", 'marker = f"x-{uuid.uuid4()}"'),
        ("ClientErrorReport.message.like(marker)", "marker = str(uuid.uuid4())"),
        ("ClientErrorReport.message.ilike(marker)", "marker = str(uuid.uuid4())"),
        ("marker == ClientErrorReport.message", "marker = str(uuid.uuid4())"),
        ("ClientErrorReport.message == marker", 'marker = "x-" + uuid.uuid4().hex[:8] + "-" + str(uuid.uuid4())'),
    ],
)
def test_a_lookup_by_a_uuid_marker_is_caught_whatever_the_spelling(lookup: str, assignment: str) -> None:
    source = f"def test_it():\n    {assignment}\n    select(ClientErrorReport).where({lookup})\n"

    [problem] = python_marker_problems(source)

    assert "marker" in problem and "scrub_proof_marker" in problem


def test_an_inline_uuid_is_caught() -> None:
    source = "def test_it():\n    select(ClientErrorReport).where(ClientErrorReport.message == str(uuid.uuid4()))\n"

    [problem] = python_marker_problems(source)

    assert "str(uuid.uuid4())" in problem


def test_a_second_uuid_marker_beside_a_good_one_is_caught() -> None:
    """One call to the helper somewhere in the file must not excuse a lookup by a different marker."""
    source = textwrap.dedent(
        '''
        async def test_good():
            marker = scrub_proof_marker("serve-only")
            select(ClientErrorReport).where(ClientErrorReport.message == marker)

        async def test_bad():
            other = f"audit-skip-{uuid.uuid4()}"
            select(ClientErrorReport).where(ClientErrorReport.message == other)
        '''
    )

    [problem] = python_marker_problems(source)

    assert "other" in problem and "marker" not in problem.replace("scrub_proof_marker", "")


def test_a_problem_names_the_line_of_the_bad_assignment_not_the_lookup() -> None:
    source = textwrap.dedent(
        '''
        async def test_good():
            marker = scrub_proof_marker("serve-only")
            select(ClientErrorReport).where(ClientErrorReport.message == marker)

        async def test_bad():
            marker = f"audit-skip-{uuid.uuid4()}"
        '''
    )

    [problem] = python_marker_problems(source)

    assert problem.startswith("line 7:")
    assert "audit-skip" in problem


def test_a_parameter_cannot_be_followed_so_it_is_reported_with_the_fix() -> None:
    source = "async def _stored(marker: str):\n    select(ClientErrorReport).where(ClientErrorReport.message == marker)\n"

    [problem] = python_marker_problems(source)

    assert "line 2:" in problem and "not assigned from scrub_proof_marker" in problem and "where it is looked up" in problem


def test_a_helpers_return_value_cannot_be_followed_so_it_is_reported() -> None:
    source = "def test_it():\n    select(ClientErrorReport).where(ClientErrorReport.message == _marker())\n"

    [problem] = python_marker_problems(source)

    assert "_marker()" in problem and "not made by scrub_proof_marker" in problem


def test_a_lookup_the_checker_cannot_read_is_a_problem_not_a_pass() -> None:
    assert python_marker_problems("x = 1\n") != []


def test_lookup_files_include_subfolders(tmp_path: Path) -> None:
    (tmp_path / "nested" / "deeper").mkdir(parents=True)
    (tmp_path / "test_top.py").write_text("select(ClientErrorReport).where(ClientErrorReport.message == marker)\n")
    (tmp_path / "nested" / "deeper" / "test_deep.py").write_text("ClientErrorReport.message.contains(marker)\n")
    (tmp_path / "nested" / "test_spaced.py").write_text("ClientErrorReport.message  ==  marker\n")
    (tmp_path / "nested" / "test_unrelated.py").write_text("assert found.message == 'x'\n")

    found = {path.name for path in python_lookup_files(tmp_path)}

    assert found == {"test_top.py", "test_deep.py", "test_spaced.py"}


# --- TypeScript E2E specs ---

TS_GOOD = '''
import { scrubProofMarker } from "./fixtures/scrub-proof-marker";
import { deleteClientErrorReports as deleteReports, storedClientErrorReports as storedReports } from "./fixtures/client-error-reports";

test("a", async ({ api }) => {
  const marker = scrubProofMarker("browser-uncaught");
  const [report] = await storedReports(api, marker);
  await deleteReports(api, marker);
});
'''


def test_an_e2e_spec_that_uses_the_fixture_passes() -> None:
    assert e2e_marker_problems(TS_GOOD) == []
    assert e2e_marker_prefixes(TS_GOOD) == ["browser-uncaught"]


@pytest.mark.parametrize(
    "assignment",
    [
        'const marker = `e2e-uncaught-${randomUUID()}`;',
        'const marker = "e2e-" + randomUUID();',
        "const marker = randomUUID();",
        'const marker = scrubProofMarker(`browser-${suffix}`);',
    ],
)
def test_an_e2e_spec_with_another_kind_of_marker_is_caught(assignment: str) -> None:
    source = TS_GOOD.replace('const marker = scrubProofMarker("browser-uncaught");', assignment)

    assert any("marker" in problem for problem in e2e_marker_problems(source))


def test_a_second_e2e_marker_beside_a_good_one_is_caught() -> None:
    source = TS_GOOD.replace(
        "  await deleteReports(api, marker);",
        '  const other = `e2e-${randomUUID()}`;\n  await deleteReports(api, other);',
    )

    assert any("other" in problem for problem in e2e_marker_problems(source))


def test_an_inline_e2e_marker_is_caught() -> None:
    source = TS_GOOD.replace("storedReports(api, marker)", "storedReports(api, `e2e-${randomUUID()}`)")

    assert any("randomUUID" in problem for problem in e2e_marker_problems(source))


def test_a_direct_message_contains_lookup_is_checked_too() -> None:
    source = 'import { scrubProofMarker } from "./fixtures/scrub-proof-marker";\n' + textwrap.dedent(
        '''
        const marker = `e2e-${randomUUID()}`;
        await api.get("/test/client-error-reports", { params: { message_contains: marker } });
        '''
    )

    assert any("marker" in problem for problem in e2e_marker_problems(source))


def test_an_e2e_spec_that_does_not_import_the_fixture_is_caught() -> None:
    source = TS_GOOD.replace('import { scrubProofMarker } from "./fixtures/scrub-proof-marker";\n', "")

    assert any("does not import scrubProofMarker" in problem for problem in e2e_marker_problems(source))


def test_e2e_lookup_specs_include_subfolders(tmp_path: Path) -> None:
    (tmp_path / "sub").mkdir()
    (tmp_path / "sub" / "deep.spec.ts").write_text('await api.get("/test/client-error-reports", {});\n')
    (tmp_path / "other.spec.ts").write_text("test('x', () => {});\n")
    (tmp_path / "fixtures").mkdir()
    (tmp_path / "fixtures" / "client-error-reports.ts").write_text("export const x = 1;\n")

    assert [path.name for path in e2e_lookup_specs(tmp_path)] == ["deep.spec.ts"]


def test_a_spec_that_only_imports_from_the_report_fixture_is_not_a_lookup_spec(tmp_path: Path) -> None:
    """The fixture's import path names the endpoint's last segment; only a call to the endpoint or its functions looks one up."""
    (tmp_path / "waits.spec.ts").write_text('import { reportSent } from "./fixtures/client-error-reports";\n')
    (tmp_path / "looks.spec.ts").write_text('import { storedClientErrorReports } from "./fixtures/client-error-reports";\n')

    assert [path.name for path in e2e_lookup_specs(tmp_path)] == ["looks.spec.ts"]
