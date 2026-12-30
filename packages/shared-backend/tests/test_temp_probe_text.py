"""``without_schema_qualifier`` reads identifiers the way Postgres does and touches nothing else."""
from __future__ import annotations

import pytest

from platform_shared.testing.temp_probe import without_schema_qualifier


@pytest.mark.parametrize(
    ("condition", "expected"),
    [
        pytest.param("public.t.status IS NULL", "t.status IS NULL", id="qualified"),
        pytest.param('"public"."t"."status" IS NULL', '"t"."status" IS NULL', id="quoted"),
        pytest.param("PUBLIC . T.status IS NULL", "T.status IS NULL", id="case-and-spaces-when-unquoted"),
        pytest.param('"PUBLIC".t.status IS NULL', '"PUBLIC".t.status IS NULL', id="a-quoted-schema-is-case-sensitive"),
        pytest.param("other.t.status IS NULL", "other.t.status IS NULL", id="another-schema-is-kept"),
        pytest.param("public.u.status IS NULL", "public.u.status IS NULL", id="another-table-is-kept"),
        pytest.param("status IS NULL", "status IS NULL", id="unqualified"),
        pytest.param("t.status IS NULL AND public.t.id > 0", "t.status IS NULL AND t.id > 0", id="mixed"),
        pytest.param("status <> 'public.t.x'", "status <> 'public.t.x'", id="literal"),
        pytest.param("status <> 'a''public.t.x'", "status <> 'a''public.t.x'", id="literal-with-doubled-quote"),
        pytest.param(r"status <> E'\'public.t.x'", r"status <> E'\'public.t.x'", id="escape-string-with-escaped-quote"),
        pytest.param("status <> $q$public.t.x$q$", "status <> $q$public.t.x$q$", id="dollar-quoted"),
        pytest.param("status <> 'public.t.x' AND public.t.id > 0", "status <> 'public.t.x' AND t.id > 0", id="literal-then-qualified"),
        pytest.param('"it\'s" = 1 AND public.t.id > 0', '"it\'s" = 1 AND t.id > 0', id="quote-inside-a-quoted-identifier"),
        pytest.param("xpublic.t.status IS NULL", "xpublic.t.status IS NULL", id="longer-name-ending-in-the-schema"),
    ],
)
def test_without_schema_qualifier(condition: str, expected: str) -> None:
    assert without_schema_qualifier(condition, "public", "t") == expected
