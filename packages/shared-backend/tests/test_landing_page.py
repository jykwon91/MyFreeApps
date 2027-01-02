"""Landing page conformance — keep myfreeapps.org in sync with what's deployed.

The landing page (sites/landing/public/) is hand-written static HTML served by
host Caddy (infra/Caddyfile). These tests fail CI when:

- an app hostname is added to infra/Caddyfile but not linked from the page
  (a deployed app nobody can find), or the page links a hostname host Caddy
  does not serve (a dead link);
- any page under public/ grows a <script>, <style>, or style="" attribute, which the
  landing block's CSP (`default-src 'none'; style-src 'self'`) would block —
  silently, in the browser only;
- an internal link on any page points at a file that does not exist, or the
  MyQuickList support address is defined in more than one place;
- the Caddy `root` stops pointing at the directory the page lives in.

Each test is one assertion. The error message is the fix.
"""
from __future__ import annotations

import re
from html.parser import HTMLParser
from pathlib import Path

import pytest

# tests/ -> shared-backend/ -> packages/ -> repo/
_REPO_ROOT = Path(__file__).resolve().parents[3]
_CADDYFILE = _REPO_ROOT / "infra" / "Caddyfile"
_PUBLIC_DIR = _REPO_ROOT / "sites" / "landing" / "public"
_VPS_CHECKOUT = "/srv/myfreeapps"
_APEX = "myfreeapps.org"

# Hostnames host Caddy serves that are infrastructure, not apps a person visits.
_NON_APP_HOSTS = {"storage.myfreeapps.org", "www.myfreeapps.org"}

_SITE_ADDRESS_LINE = re.compile(r"^([a-z0-9][a-z0-9.,\s-]*?)\s*\{\s*$")
_APP_URL = re.compile(r"^https://([a-z0-9-]+\.myfreeapps\.org)/?$")


class _PageScan(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.hrefs: list[str] = []
        self.forbidden: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = dict(attrs)
        if tag in ("script", "style"):
            self.forbidden.append(f"<{tag}>")
        if "style" in attr_map:
            self.forbidden.append(f'<{tag} style="...">')
        if tag == "a" and attr_map.get("href"):
            self.hrefs.append(attr_map["href"] or "")


def _caddy_site_blocks() -> dict[str, str]:
    """Map each top-level site address in infra/Caddyfile to its block body."""
    blocks: dict[str, str] = {}
    lines = _CADDYFILE.read_text(encoding="utf-8").splitlines()
    for i, line in enumerate(lines):
        match = _SITE_ADDRESS_LINE.match(line)
        if not match:
            continue
        body: list[str] = []
        for inner in lines[i + 1:]:
            if inner.startswith("}"):
                break
            body.append(inner)
        for address in match.group(1).split(","):
            blocks[address.strip()] = "\n".join(body)
    return blocks


def _served_app_hosts() -> set[str]:
    return {
        host
        for host in _caddy_site_blocks()
        if host.endswith(f".{_APEX}") and host not in _NON_APP_HOSTS
    }


def _scan_page() -> _PageScan:
    scan = _PageScan()
    scan.feed((_PUBLIC_DIR / "index.html").read_text(encoding="utf-8"))
    return scan


def _linked_app_hosts() -> set[str]:
    return {
        match.group(1)
        for href in _scan_page().hrefs
        if (match := _APP_URL.match(href))
    }


def test_every_deployed_app_is_linked() -> None:
    missing = _served_app_hosts() - _linked_app_hosts()
    assert not missing, (
        f"infra/Caddyfile serves {sorted(missing)} but sites/landing/public/index.html "
        "does not link to it. Add a card for the app to the landing page (or, if the "
        "hostname is infrastructure rather than an app, add it to _NON_APP_HOSTS here)."
    )


def test_every_app_link_is_served() -> None:
    dead = _linked_app_hosts() - _served_app_hosts()
    assert not dead, (
        f"sites/landing/public/index.html links {sorted(dead)} but infra/Caddyfile has "
        "no site block for it — the link is dead. Remove the card or add the host block."
    )


def test_page_has_no_csp_blocked_markup() -> None:
    # Every page under public/ (the landing page and /jason/) is served by the
    # same myfreeapps.org block, so every one is under the same CSP.
    forbidden: dict[str, list[str]] = {}
    for page in sorted(_PUBLIC_DIR.rglob("*.html")):
        scan = _PageScan()
        scan.feed(page.read_text(encoding="utf-8"))
        if scan.forbidden:
            forbidden[page.relative_to(_REPO_ROOT).as_posix()] = scan.forbidden
    assert not forbidden, (
        f"{forbidden}: the myfreeapps.org CSP allows no scripts and only same-origin "
        "stylesheets — move styling into a .css file and keep the pages script-free."
    )


def test_caddy_root_points_at_landing_page() -> None:
    body = _caddy_site_blocks().get(_APEX, "")
    expected_root = f"{_VPS_CHECKOUT}/{_PUBLIC_DIR.relative_to(_REPO_ROOT).as_posix()}"
    assert f"root * {expected_root}" in body, (
        f"The {_APEX} block in infra/Caddyfile must serve `root * {expected_root}` — "
        "the checkout path of sites/landing/public/ on the VPS."
    )


def test_landing_page_files_exist() -> None:
    missing = [
        name for name in ("index.html", "styles.css") if not (_PUBLIC_DIR / name).is_file()
    ]
    assert not missing, (
        f"sites/landing/public/ is missing {missing}; deploy-landing.yml verifies both "
        "serve with HTTP 200 after every deploy."
    )


_STORE_APPS = ("myquicklist", "myrecipes")
_SUPPORT_PAGES = [_PUBLIC_DIR / app / "support" / "index.html" for app in _STORE_APPS]
_SUPPORT_EMAIL = "mybookkeeper6@gmail.com"


def _internal_target(href: str) -> Path | None:
    if not href.startswith("/") or href.startswith("//"):
        return None
    path = _PUBLIC_DIR / href.split("#")[0].lstrip("/")
    return path / "index.html" if href.split("#")[0].endswith("/") else path


def test_internal_links_resolve_to_files() -> None:
    dead: list[str] = []
    for page in sorted(_PUBLIC_DIR.rglob("*.html")):
        scan = _PageScan()
        scan.feed(page.read_text(encoding="utf-8"))
        for href in scan.hrefs:
            target = _internal_target(href)
            if target is not None and not target.is_file():
                dead.append(f"{page.relative_to(_REPO_ROOT).as_posix()} -> {href}")
    assert not dead, f"Internal links with no file behind them: {dead}"


@pytest.mark.parametrize("app", _STORE_APPS)
def test_landing_page_links_the_store_pages(app: str) -> None:
    hrefs = _scan_page().hrefs
    assert f"/{app}/privacy/" in hrefs and f"/{app}/support/" in hrefs, (
        f"The landing page must link the {app} privacy policy and support pages: "
        "the App Store listing points at them."
    )


def test_the_support_address_is_defined_once_per_store_app() -> None:
    # Each privacy policy points at its app's Support page for contact, so changing the
    # address is one edit per app. Any other page naming it would drift.
    holders = [
        page.relative_to(_REPO_ROOT).as_posix()
        for page in sorted(_PUBLIC_DIR.rglob("*.html"))
        if page != _PUBLIC_DIR / "jason" / "index.html"
        and "mailto:" in page.read_text(encoding="utf-8")
    ]
    supports = sorted(page.relative_to(_REPO_ROOT).as_posix() for page in _SUPPORT_PAGES)
    assert holders == supports, (
        f"A contact address must be a mailto: link only in {supports}; found mailto: links in {holders}."
    )
    for page in _SUPPORT_PAGES:
        assert f"mailto:{_SUPPORT_EMAIL}" in page.read_text(encoding="utf-8"), (
            f"{page.relative_to(_REPO_ROOT).as_posix()} must link mailto:{_SUPPORT_EMAIL}, the support address."
        )
    elsewhere = [
        page.relative_to(_REPO_ROOT).as_posix()
        for page in sorted(_PUBLIC_DIR.rglob("*.html"))
        if page not in _SUPPORT_PAGES and _SUPPORT_EMAIL in page.read_text(encoding="utf-8")
    ]
    assert not elsewhere, f"{_SUPPORT_EMAIL} is defined in {supports} only; also found in {elsewhere}."


def test_myrecipes_pages_say_recipes_are_private_until_shared() -> None:
    # A recipe is private until its owner turns on "Share publicly" (recipe.visibility), so no
    # MyRecipes page may tell people their recipes are public, and the privacy policy must say who
    # can see one and when.
    pages = {name: (_PUBLIC_DIR / "myrecipes" / name / "index.html").read_text(encoding="utf-8") for name in ("privacy", "support")}
    for name, text in pages.items():
        assert "Recipes are public" not in text, f"myrecipes/{name} says recipes are public; they are private by default."
        assert "Everyone who opens MyRecipes can read" not in text, f"myrecipes/{name} says everyone can read your recipes."
    privacy = pages["privacy"]
    assert "Your recipes are private" in privacy and "Share publicly" in privacy, (
        "The MyRecipes privacy policy must say recipes are private and become public only through Share publicly."
    )
    assert "Share publicly" in pages["support"], "The MyRecipes support page must explain Share publicly."
    # Recipes that existed when visibility was added stayed public; both pages must say so.
    for name, text in pages.items():
        assert "Recipes saved before this change stay shared until you turn the switch off." in " ".join(text.split()), (
            f"myrecipes/{name} must say recipes saved before the change stay shared until the owner turns the switch off."
        )
