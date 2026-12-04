"""No app stores or shows the raw text of an exception that may be a database error.

A database error's message holds row values and bound parameters. The Sentry
scrubber only sees what goes to Sentry, so text written to a table or a reply, or
printed, goes through ``storable_exception_text``. ``exception_text_uses``
says what counts.
"""
from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

import pytest

from tests.exception_text_uses import ExceptionTextUse, find_exception_text_uses

_REPO = Path(__file__).resolve().parents[3]
_SHARED = _REPO / "packages" / "shared-backend" / "platform_shared"
_APP_ROOTS = tuple(sorted(_REPO.glob("apps/*/backend/app")))
_SCAFFOLD_ROOT = _REPO / "infra" / "templates" / "scaffold" / "backend" / "app"
_SOURCE_ROOTS = (_SHARED, _SCAFFOLD_ROOT, *_APP_ROOTS)
# These take a database error's text apart in order to withhold it.
_WITHHOLDING_MODULES = "database_error_*.py"
# (module, function, code) that reads an exception's fields without keeping their text.
_INSPECTS_ONLY = frozenset({
    # Asks whether the wrapped reason is a urllib3 "never connected" error.
    ("packages/shared-backend/platform_shared/services/sms_service.py", "_never_reached_twilio", "exc.args"),
})


def _modules(root: Path) -> Iterator[Path]:
    withholding = set((_SHARED / "core").glob(_WITHHOLDING_MODULES))
    return (path for path in sorted(root.rglob("*.py")) if path not in withholding)


def _uses(root: Path) -> Iterator[tuple[str, ExceptionTextUse]]:
    for path in _modules(root):
        for use in find_exception_text_uses(path.read_text(encoding="utf-8")):
            yield path.relative_to(_REPO).as_posix(), use


@pytest.mark.parametrize("root", _SOURCE_ROOTS, ids=lambda root: root.relative_to(_REPO).as_posix())
def test_exception_text_goes_through_storable_exception_text(root: Path) -> None:
    found = [
        f"{module}:{use.line}: {use.code}"
        for module, use in _uses(root)
        if (module, use.function, use.code) not in _INSPECTS_ONLY
    ]
    assert not found, (
        "Raw text of an exception that may be a database error (its message holds row values). "
        "Use platform_shared.core.storable_exception_text.storable_exception_text(exc):\n"
        + "\n".join(found)
    )


def test_every_inspection_exemption_is_still_needed() -> None:
    present = {(module, use.function, use.code) for root in _SOURCE_ROOTS for module, use in _uses(root)}
    assert _INSPECTS_ONLY <= present


def test_every_apps_backend_is_scanned() -> None:
    apps = {path.parent.name for path in _REPO.glob("apps/*/backend")}
    scanned = {root.parent.parent.name for root in _APP_ROOTS}
    assert apps and scanned == apps
    assert any(_SCAFFOLD_ROOT.rglob("*.py"))


def _handler(body: str, clause: str = "except Exception as exc:") -> str:
    lines = "\n".join(f"        {line}" for line in body.splitlines())
    return f"def run():\n    try:\n        work()\n    {clause}\n{lines}\n"


@pytest.mark.parametrize(
    "source",
    [
        _handler("row.error = str(exc)[:300]"),
        _handler("row.error = repr(exc)"),
        _handler("record(f'failed: {exc}')"),
        _handler("record(f'failed: {exc!r}')"),
        _handler("record(f'failed: {exc.orig}')"),
        _handler("record('failed: %s' % exc)"),
        _handler("record('failed: {}'.format(exc))"),
        _handler("row.error = exc.args[0]"),
        _handler("row.error = traceback.format_exc()"),
        _handler("row.error = traceback.format_exc()", "except:"),
        _handler("raise HTTPException(status_code=502, detail=f'failed: {exc}') from exc"),
        _handler("return Result(error=str(exc))", "except (ValueError, Exception) as exc:"),
        _handler("row.error = str(exc.orig)", "except sqlalchemy.exc.IntegrityError as exc:"),
        _handler("row.error = str(exc)", "except SQLAlchemyError as exc:"),
        _handler("row.error = str(exc)", "except InvalidRequestError as exc:"),
        _handler("row.values = exc.params", "except StatementError as exc:"),
        "def describe(exc: Union[Exception, None]) -> str:\n    return str(exc)\n",
        _handler("sync_log_repo.fail(db, error=str(exc))"),
        "def describe(exc: Exception) -> str:\n    return str(exc)\n",
        "def describe(exc: BaseException | None) -> str:\n    return f'{exc}'\n",
        "async def record(db, *, exc: Optional[Exception]):\n    db.add(Row(error=str(exc)))\n",
        "def describe(exc: Exception) -> str:\n    if isinstance(exc, SQLAlchemyError):\n        return str(exc)\n",
    ],
)
def test_the_scan_reports_taken_text(source: str) -> None:
    assert find_exception_text_uses(source)


@pytest.mark.parametrize(
    "source",
    [
        _handler("row.error = storable_exception_text(exc)[:300]"),
        _handler("row.error = type(exc).__name__"),
        _handler("logger.warning('failed: %s', str(exc))"),
        _handler("self._logger.error(f'failed: {exc}')"),
        _handler("raise UploadFailed(f'failed: {exc}') from exc"),
        _handler("row.error = str(exc)", "except ValueError as exc:"),
        _handler("row.error = str(exc)", "except (KeyError, LookupError) as exc:"),
        _handler("if isinstance(exc, QuotaError):\n    row.error = str(exc)"),
        _handler("row.error = str(exc) if isinstance(exc, QuotaError) else FIXED"),
        _handler("row.constraint = name_of(exc.orig)", "except IntegrityError as exc:"),
        "def describe(exc: QuotaError) -> str:\n    return str(exc)\n",
    ],
)
def test_the_scan_allows(source: str) -> None:
    assert find_exception_text_uses(source) == []
