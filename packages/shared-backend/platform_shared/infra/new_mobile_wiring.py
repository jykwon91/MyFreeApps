"""The repo files ``new_mobile`` edits besides ``apps/<slug>/mobile``: CI, Dependabot and the backend's phone sign-in.

Each edit inserts at a named anchor and raises :class:`ScaffoldError` when the anchor is gone, so
a file restructured away from what this expects fails the run (and ``new_mobile`` undoes it) instead
of leaving the new phone app half wired. Running it on a file that already has the app's entry is a no-op.
"""

from __future__ import annotations

import re
import shutil
from collections.abc import Callable
from pathlib import Path

from platform_shared.infra.new_app import ScaffoldError

_CI_WORKFLOW = Path(".github/workflows/ci.yml")
_CI_CHANGES = Path(".github/scripts/ci_changes.py")
_NIGHTLY = Path(".github/workflows/nightly.yml")
_DEPENDABOT = Path(".github/dependabot.yml")
_BACKEND_TEMPLATE = Path("infra/templates/scaffold-mobile-backend")
# Where the generated backend's files are, and the template each is copied from. The test differs by how the
# app's one account is made: an open-sign-up app registers users through a `user_factory` fixture, a single-user
# app (no /register, no such fixture) builds its operator itself.
_BACKEND_FILE = Path("app/api/mobile_auth.py")
_BACKEND_TEST = Path("tests/test_mobile_auth.py")
_BACKEND_TEST_TEMPLATES = {False: _BACKEND_TEST, True: Path("tests/single_user/test_mobile_auth.py")}
_TEMPLATE_DEPENDABOT_DIRECTORY = "/infra/templates/scaffold-mobile"


def _insert_before(text: str, anchor: str, addition: str, where: Path) -> str:
    """``text`` with ``addition`` placed immediately before the one ``anchor`` line, or an error if it isn't there once."""
    if text.count(anchor) != 1:
        raise ScaffoldError(f"{where} no longer has exactly one {anchor.strip()!r} for new_mobile to insert before.")
    return text.replace(anchor, addition + anchor, 1)


def _wire_ci_workflow(text: str, slug: str) -> str:
    job = f"mobile-{slug}"
    if f"\n  {job}:\n" in text:
        return text
    output = f"      mobile_{slug}: ${{{{ steps.filter.outputs.mobile_{slug} }}}}\n"
    text = _insert_before(text, "      mobile_foundation: ", output, _CI_WORKFLOW)
    block = (
        f"  {job}:\n"
        "    needs: changes\n"
        f"    if: ${{{{ !cancelled() && needs.changes.outputs.mobile_{slug} != 'false' }}}}\n"
        f"    uses: ./.github/workflows/ci-mobile-{slug}.yml\n\n"
    )
    text = _insert_before(text, "  # The one required status check", block, _CI_WORKFLOW)
    return _insert_before(text, "    if: ${{ always() }}\n", f"      - {job}\n", _CI_WORKFLOW)


def _wire_ci_changes(text: str, slug: str) -> str:
    rule = f'    "mobile_{slug}": ['
    if rule in text:
        return text
    block = (
        f"{rule}\n"
        f'        "apps/{slug}/mobile/**",\n'
        f'        "apps/{slug}/api-client/**",\n'
        "        *_MOBILE_PATHS,\n"
        f'        ".github/workflows/ci-mobile-{slug}.yml",\n'
        "    ],\n"
    )
    text = _insert_before(text, '    "mobile_foundation": [', block, _CI_CHANGES)
    # An app without a phone app carves out only the shared phone package; with one, its own phone files too.
    no_phone = re.compile(
        rf'(    # No mobile app yet[^\n]*\n)?    "{re.escape(slug)}": \[\*_web_app_rules\("{re.escape(slug)}", phone_excluded=False\), "!packages/shared-mobile/\*\*"\],\n'
    )
    text, flipped = no_phone.subn(f'    "{slug}": _web_app_rules("{slug}"),\n', text)
    if not flipped and f'"{slug}": _web_app_rules("{slug}")' not in text:
        raise ScaffoldError(f'{_CI_CHANGES} has no web rule for "{slug}" that new_mobile knows how to update.')
    return text


def _wire_nightly(text: str, slug: str) -> str:
    job = f"mobile-{slug}"
    if f"\n  {job}:\n" in text:
        return text
    block = (
        f"  {job}:\n"
        "    needs: plan\n"
        "    if: ${{ !cancelled() && needs.plan.outputs.run != 'false' }}\n"
        f"    uses: ./.github/workflows/ci-mobile-{slug}.yml\n\n"
    )
    text = _insert_before(text, "  report:\n", block, _NIGHTLY)
    return _insert_before(text, "    if: ${{ always() }}\n", f"      - {job}\n", _NIGHTLY)


def _wire_dependabot(text: str, slug: str) -> str:
    directory = f"/apps/{slug}/mobile"
    if f'directory: "{directory}"' in text:
        return text
    start = text.find(f'  - package-ecosystem: "npm"\n    directory: "{_TEMPLATE_DEPENDABOT_DIRECTORY}"\n')
    if start < 0:
        raise ScaffoldError(f"{_DEPENDABOT} has no {_TEMPLATE_DEPENDABOT_DIRECTORY} entry for new_mobile to copy.")
    end = text.find("\n  - package-ecosystem", start + 1)
    entry = text[start:] if end < 0 else text[start : end + 1]
    # The next entry's leading comment lines (`# GitHub Actions versions`) belong to it, not to this one.
    entry = re.sub(r"(?:\n[ ]*#[^\n]*)+\n*\Z", "", entry)
    copied = entry.replace(_TEMPLATE_DEPENDABOT_DIRECTORY, directory).replace('"shared"', f'"{slug}"')
    return _insert_before(text, entry, copied + "\n", _DEPENDABOT)


def _wire_main(text: str, where: Path) -> str:
    if "app.include_router(mobile_auth.router)" in text:
        return text
    imports = re.search(r"^from app\.api import (\([^)]*\)|[^\n(]+)$", text, re.MULTILINE)
    mount = "app.include_router(totp.router)\n"
    if imports is None or text.count(mount) != 1:
        raise ScaffoldError(
            f"{where} has no `from app.api import ...` statement and a single `{mount.strip()}` for "
            "new_mobile to wire mobile_auth into; add them by hand (see apps/mybookkeeper/backend/app/main.py)."
        )
    wrapped = imports[1].startswith("(")
    listed = imports[1].strip("()")
    names = sorted({*(name.strip() for name in listed.split(",") if name.strip()), "mobile_auth"})
    statement = (
        "from app.api import (\n" + "".join(f"    {name},\n" for name in names) + ")"
        if wrapped
        else f"from app.api import {', '.join(names)}"
    )
    text = text.replace(imports[0], statement, 1)
    return text.replace(mount, mount + "app.include_router(mobile_auth.router)\n", 1)


def _write(path: Path, text: str, saved: dict[Path, str | None]) -> None:
    saved.setdefault(path, path.read_text(encoding="utf-8") if path.is_file() else None)
    path.write_text(text, encoding="utf-8", newline="\n")


def _edit(root: Path, rel: Path, edit: Callable[..., str], saved: dict[Path, str | None], *args: object) -> bool:
    path = root / rel
    if not path.is_file():
        raise ScaffoldError(f"{rel} is missing, so new_mobile can't wire the new phone app into it.")
    before = path.read_text(encoding="utf-8")
    after = edit(before, *args)
    if after != before:
        _write(path, after, saved)
    return after != before


def wire_repo(
    root: Path, slug: str, *, phone_sign_in: bool, single_user: bool, saved: dict[Path, str | None]
) -> list[str]:
    """Wire ``slug``'s new phone app into CI, Dependabot and (with sign-in) its backend. Returns the files changed.

    Every file is recorded in ``saved`` before it is written, for ``new_mobile`` to put back on failure.
    """
    changed: list[str] = []
    for rel, edit in (
        (_CI_WORKFLOW, _wire_ci_workflow),
        (_CI_CHANGES, _wire_ci_changes),
        (_NIGHTLY, _wire_nightly),
        (_DEPENDABOT, _wire_dependabot),
    ):
        if _edit(root, rel, edit, saved, slug):
            changed.append(str(rel))
    if phone_sign_in:
        backend = Path("apps") / slug / "backend"
        for rel, template_rel in (
            (_BACKEND_FILE, _BACKEND_FILE),
            (_BACKEND_TEST, _BACKEND_TEST_TEMPLATES[single_user]),
        ):
            target = root / backend / rel
            template = root / _BACKEND_TEMPLATE / template_rel
            if not template.is_file():
                raise ScaffoldError(f"{_BACKEND_TEMPLATE / template_rel} is missing.")
            if not target.exists():
                if not target.parent.is_dir():
                    raise ScaffoldError(f"{backend / rel.parent} is missing: the backend isn't the scaffold's shape.")
                saved.setdefault(target, None)
                shutil.copyfile(template, target)
                changed.append(str(backend / rel))
        if _edit(root, backend / "app" / "main.py", _wire_main, saved, backend / "app" / "main.py"):
            changed.append(str(backend / "app" / "main.py"))
    return changed
