"""Generate an app's mobile code from ``infra/templates/scaffold-mobile/``.

The web side of the app must already exist: this reads ``apps/<slug>/app.yaml`` and the
web routes, and writes ``apps/<slug>/mobile``. Then it sets ``mobile: true`` in app.yaml,
renders the app's mobile CI workflow and copies the template's locked versions into the
root lockfile. If any of that fails, everything it did is undone. A failed lockfile update
(``npm install --package-lock-only``) only warns: the generated app is complete, and needs that
command run again. It never installs packages; see ``new_app._update_root_lockfile``.

CLI::

    python -m platform_shared.infra.new_mobile mypizzatracker

Optional flags::

    --skip-render   Don't render the mobile CI workflow (needs a complete app.yaml).
    --skip-npm      Don't touch the root lockfile.
    --skip-wiring   Don't edit ci.yml, ci_changes.py, nightly.yml, dependabot.yml or the backend (see new_mobile_wiring).

An app whose website has no /register route is single-user: its phone app gets no sign-up screen
(see new_mobile_single_user). An app with phone sign-in gets the backend's mobile_auth.py, its test and the
route mount, and every new phone app gets its ci.yml and nightly.yml jobs, ci_changes rule and Dependabot entry.
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

import yaml

from platform_shared.infra import mobile_lock as _mobile_lock
from platform_shared.infra import new_app as _new_app
from platform_shared.infra import new_mobile_single_user as _single_user
from platform_shared.infra import new_mobile_wiring as _wiring
from platform_shared.infra import render as _render
from platform_shared.infra import screen_map as _screen_map
from platform_shared.infra.new_app import ScaffoldError

# Left behind if someone runs the template's workspace in place.
_SKIPPED_DIRS: frozenset[str] = frozenset({"node_modules", ".expo", "dist"})

_MOBILE_FLAG = re.compile(r"^mobile:.*$", re.MULTILINE)

_SEED_REASON = "Not built yet."

# Web routes whose screen the template already ships, so a new app's map starts with them built.
_TEMPLATE_SCREENS: dict[str, str] = {
    "/login": "sign-in",
    "/register": "register",
    "/forgot-password": "forgot-password",
}

_TOKENS: tuple[str, ...] = ("__APP_DISPLAY_NAME__", "__APP_SLUG__", "__APP_SCHEME__")

# Reserved in Java, so they can't be a segment of an Android package name.
_JAVA_KEYWORDS: frozenset[str] = frozenset({
    "abstract", "assert", "boolean", "break", "byte", "case", "catch", "char", "class",
    "const", "continue", "default", "do", "double", "else", "enum", "extends", "false",
    "final", "finally", "float", "for", "goto", "if", "implements", "import", "instanceof",
    "int", "interface", "long", "native", "new", "null", "package", "private", "protected",
    "public", "return", "short", "static", "strictfp", "super", "switch", "synchronized",
    "this", "throw", "throws", "transient", "true", "try", "void", "volatile", "while",
})


def _scheme_for(slug: str) -> str:
    """Slugs allow hyphens. URL schemes and Android package segments can't both take them."""
    return slug.replace("-", "")


def _escaped(value: str) -> str:
    """Escape a value for inside a double-quoted string, in JSON or in JS.

    The template only uses tokens inside those strings. JSX attributes don't take
    backslash escapes, so it writes `heading={"__APP_DISPLAY_NAME__"}` to get a JS one.
    """
    return json.dumps(value, ensure_ascii=False)[1:-1]


def _validate_identifiers(root: Path, slug: str, scheme: str) -> None:
    if scheme in _JAVA_KEYWORDS:
        raise ScaffoldError(
            f"Slug {slug!r} would give the Android package org.myfreeapps.{scheme}, and "
            f"{scheme!r} is a reserved word in Java. Pick another name."
        )
    for other_app_json in root.glob("apps/*/mobile/app.json"):
        other = other_app_json.parent.parent.name
        if other != slug and _scheme_for(other) == scheme:
            raise ScaffoldError(
                f"Slugs {slug!r} and {other!r} would share the bundle ID "
                f"org.myfreeapps.{scheme}. Pick another name."
            )


def _load_display_name(root: Path, slug: str) -> str:
    try:
        config = _render._load_app_config(root, slug)
    except (ValueError, yaml.YAMLError) as exc:
        raise ScaffoldError(f"Can't read apps/{slug}/app.yaml: {exc}") from exc
    display_name = config.get("app_display_name")
    if not isinstance(display_name, str) or not display_name.strip():
        raise ScaffoldError(f"apps/{slug}/app.yaml must set `app_display_name`.")
    return display_name


def _read_or_none(path: Path) -> str | None:
    return path.read_text(encoding="utf-8") if path.is_file() else None


def _restore(saved: dict[Path, str | None]) -> None:
    for path, text in saved.items():
        if text is None:
            path.unlink(missing_ok=True)
        else:
            path.write_text(text, encoding="utf-8", newline="\n")


def _set_package_name(mobile_dir: Path, slug: str) -> None:
    # Not a token: the template is an npm workspace, and `__APP_SLUG__-mobile` is not a
    # valid package name.
    manifest_path = mobile_dir / "package.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["name"] = f"{slug}-mobile"
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n")


def _set_mobile_flag(app_yaml: Path) -> None:
    # Edited as text, because a YAML round trip would drop the file's comments.
    text = app_yaml.read_text(encoding="utf-8")
    if _MOBILE_FLAG.search(text):
        text = _MOBILE_FLAG.sub("mobile: true", text)
    else:
        text = text.rstrip("\n") + "\nmobile: true\n"
    app_yaml.write_text(text, encoding="utf-8", newline="\n")


def scaffold_mobile(
    *,
    slug: str,
    repo_root: Path | None = None,
    skip_render: bool = False,
    skip_npm: bool = False,
    skip_wiring: bool = False,
) -> dict[str, object]:
    """Programmatic entry point. Raises :class:`ScaffoldError` on invalid input."""
    _new_app._validate_slug(slug)

    root = repo_root or _new_app._repo_root()
    app_dir = root / "apps" / slug
    app_yaml = app_dir / "app.yaml"
    if not app_yaml.is_file():
        raise ScaffoldError(f"{app_yaml} is missing. Create the app first with new_app.")

    mobile_dir = app_dir / "mobile"
    if mobile_dir.exists():
        raise ScaffoldError(f"Target {mobile_dir} already exists. Refusing to overwrite.")

    template_root = root / "infra" / "templates" / "scaffold-mobile"
    if not template_root.is_dir():
        raise ScaffoldError(f"Scaffold templates missing at {template_root}")

    scheme = _scheme_for(slug)
    _validate_identifiers(root, slug, scheme)
    display_name = _load_display_name(root, slug)
    try:
        routes = _screen_map.web_routes(root, slug)
    except _screen_map.ScreenMapError as exc:
        raise ScaffoldError(str(exc)) from exc

    replacements = {
        "__APP_SLUG__": slug,
        "__APP_DISPLAY_NAME__": _escaped(display_name),
        "__APP_SCHEME__": scheme,
    }

    # Built beside the target and moved into place, so it appears whole or not at all.
    staging = Path(tempfile.mkdtemp(prefix=".mobile-staging-", dir=app_dir))
    saved: dict[Path, str | None] = {app_yaml: app_yaml.read_text(encoding="utf-8")}
    rendered: list[str] = []
    wired: list[str] = []
    try:
        file_count = _new_app._walk_and_copy(
            template_root, staging, replacements, tokens=_TOKENS, skip_dirs=_SKIPPED_DIRS  # gitleaks:allow
        )
        _set_package_name(staging, slug)
        if _single_user.is_single_user(routes):
            _single_user.apply(staging)
        (staging / _screen_map.SCREEN_MAP_FILENAME).write_text(
            _screen_map.render_seed(routes, _SEED_REASON, _TEMPLATE_SCREENS), encoding="utf-8", newline="\n"
        )
        staging.chmod(0o755)
        staging.rename(mobile_dir)

        _set_mobile_flag(app_yaml)
        if not skip_wiring:
            wired = _wiring.wire_repo(
                root,
                slug,
                phone_sign_in=_render.has_phone_sign_in(_render._load_app_config(root, slug)),
                single_user=_single_user.is_single_user(routes),
                saved=saved,
            )
        if not skip_render:
            # A dry run first: it finds what's missing from app.yaml before anything's written.
            rendered = list(_render.render_app(root, slug, write=False))
            saved.update({root / dest: _read_or_none(root / dest) for dest in rendered})
            _render.render_app(root, slug, write=True)
        if not skip_npm:
            # Last, so nothing after it can fail and leave the lockfile to undo.
            _mobile_lock.add_app_to_lockfile(root, slug)
    except Exception as exc:
        shutil.rmtree(staging, ignore_errors=True)
        shutil.rmtree(mobile_dir, ignore_errors=True)
        _restore(saved)
        raise ScaffoldError(f"Couldn't generate apps/{slug}/mobile, so nothing changed: {exc}") from exc

    lockfile_ok = False
    if not skip_npm:
        lockfile_ok = _new_app._update_root_lockfile(root)

    return {
        "mobile_dir": str(mobile_dir),
        "files_written": file_count + 1,
        "rendered": rendered,
        "wired": wired,
        "single_user": _single_user.is_single_user(routes),
        "lockfile_updated": lockfile_ok,
    }


def _cli() -> int:
    parser = argparse.ArgumentParser(
        prog="platform_shared.infra.new_mobile",
        description="Generate apps/<slug>/mobile from infra/templates/scaffold-mobile/.",
    )
    parser.add_argument("slug", help="Slug of an existing app, e.g. mypizzatracker")
    parser.add_argument("--skip-render", action="store_true",
                        help="Don't render the mobile CI workflow (needs a complete app.yaml).")
    parser.add_argument("--skip-npm", action="store_true",
                        help="Don't touch the root lockfile.")
    parser.add_argument("--skip-wiring", action="store_true",
                        help="Don't edit ci.yml, ci_changes.py, nightly.yml, dependabot.yml or the backend.")
    args = parser.parse_args()

    try:
        summary = scaffold_mobile(
            slug=args.slug,
            skip_render=args.skip_render,
            skip_npm=args.skip_npm,
            skip_wiring=args.skip_wiring,
        )
    except ScaffoldError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    print(f"Generated mobile app: {summary['mobile_dir']}")
    print(f"Files written:        {summary['files_written']}")
    print(f"Workflows rendered:   {len(summary['rendered'])}")
    print(f"Wired into:           {', '.join(summary['wired']) or 'nothing (--skip-wiring)'}")
    print(f"Next: fill in apps/{args.slug}/mobile/screen-map.yaml as screens get built.")
    print(
        "The phone app reports errors to POST /errors, so the backend needs the shared client-error wiring the "
        "scaffold has; test_conformance_client_errors.py::TestClientErrorReportingIsShared checks each part: the "
        "ClientErrorReport model (registered in app/models/__init__.py), its migration with the indexes, "
        "app/api/client_errors.py mounted in main.py with prune_client_errors=client_errors.prune_on_startup, "
        "tests/test_client_errors_auth.py, and the edge body cap in the Caddyfile."
    )
    reasons = "password reset" if summary["single_user"] else "phone sign-up and password reset"
    print(
        f"Set TURNSTILE_SITE_KEY in apps/{args.slug}/mobile/src/constants/api.ts to the website's public "
        f"0x... site key (TURNSTILE_SITE_KEY in the backend's .env.docker): {reasons} need it, "
        "and test_conformance_phone_apps.py fails until it's set."
    )
    print(
        "Before the first TestFlight build: add a 1024x1024 assets/icon.png with no "
        'transparency, point "icon" at it in app.json (Apple rejects an app with no '
        "icon), and run `npx eas-cli init` in the mobile directory."
    )
    if args.skip_npm:
        print(
            "WARNING: the root lockfile wasn't updated. From packages/shared-backend, run\n"
            f"  python -m platform_shared.infra.mobile_lock {args.slug}\n"
            "then `npm install --package-lock-only` from the monorepo root, in that order: without "
            "the first, npm picks whatever was published since the template was locked."
        )
    elif not summary["lockfile_updated"]:
        print(
            "WARNING: `npm install --package-lock-only` at the monorepo root failed. The locked "
            "versions are already in the lockfile, so run it again before pushing."
        )
    print(_new_app.INSTALL_HINT)
    return 0


if __name__ == "__main__":
    sys.exit(_cli())
