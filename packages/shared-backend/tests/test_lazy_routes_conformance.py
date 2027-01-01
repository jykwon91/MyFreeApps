"""Web route pages load on first visit, not in the entry chunk.

PR #3299 made MyLanguageTutor the pattern: `src/lazyPages.ts` holds one
`lazy(() => import(...))` per page, `routes.tsx` wraps each in a `LazyRoute` with a
skeleton fallback, and only the entry route and the 404 stay eager (the entry
route paints with no chunk fetch). The scaffold starts new apps the same way.

An app that ships its pages eagerly is listed in `_EAGER_ROUTE_APPS` with the reason;
one that is lazy is listed in `_LAZY_ROUTE_APPS`. An app in neither fails, so a new
app has to choose.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from platform_shared.infra import render as _render

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCAFFOLD = "infra/templates/scaffold/frontend"

# frontend dir -> (file holding the route table, page modules allowed in the entry chunk).
_LAZY_ROUTE_APPS: dict[str, tuple[str, set[str]]] = {
    "apps/mylanguagetutor/frontend": ("routes.tsx", {"Home", "NotFound"}),
    "apps/myjobhunter/frontend": ("routes.tsx", {"NotFound"}),
    "apps/mygamingassistant/frontend": ("routes.tsx", {"GameGrid", "NotFound"}),
    "apps/mybookkeeper/frontend": ("App.tsx", {"Forbidden"}),
    "apps/myquicklist/frontend": ("routes.tsx", {"Capture", "NotFound"}),
    "apps/myfoodlog/frontend": ("routes.tsx", {"Home", "NotFound"}),
    _SCAFFOLD: ("routes.tsx", {"Home", "NotFound"}),
}

# frontend dir -> why its pages stay in the entry chunk. Each entry here is a decision:
# measured entry-chunk size and page count, written down. Remove the entry when the app
# moves to `_LAZY_ROUTE_APPS`.
_EAGER_ROUTE_APPS: dict[str, str] = {
    "apps/myrecipes/frontend": "entry chunk 246 kB gzip with 15 pages: under the 300 kB / 25 page bar for splitting",
    "apps/mypizzatracker/frontend": "entry chunk 234 kB gzip with 15 pages: under the 300 kB / 25 page bar for splitting",
}

# Any static import of a page module: default, named or both; "@/", "./" or "../" paths; either quote.
_STATIC_PAGE_IMPORT = re.compile(
    r"""^import\s+[^;]*?\bfrom\s+["'](?:@/|\.{1,2}/)(?:[\w./-]*/)?pages/([\w/]+)["']""", re.MULTILINE
)
_LAZY_EXPORT = re.compile(r"^export const (\w+) = lazy\(\(\) => import\(\"[^\"]+\"\)\);$", re.MULTILINE)
_EXPORT_LINE = re.compile(r"^export ", re.MULTILINE)


def _frontend_dirs() -> list[str]:
    return [f"apps/{app}/frontend" for app in _render._list_apps(_REPO_ROOT)] + [_SCAFFOLD]


def _src(frontend: str, name: str) -> str:
    return (_REPO_ROOT / frontend / "src" / name).read_text(encoding="utf-8")


def test_every_frontend_decides_between_lazy_and_eager_routes() -> None:
    decided = set(_LAZY_ROUTE_APPS) | set(_EAGER_ROUTE_APPS)
    assert not set(_LAZY_ROUTE_APPS) & set(_EAGER_ROUTE_APPS), "a frontend is listed as both lazy and eager"
    assert set(_frontend_dirs()) == decided, (
        "every app frontend (and the scaffold) must be in _LAZY_ROUTE_APPS or, with a reason, "
        f"_EAGER_ROUTE_APPS; undecided or stale: {sorted(set(_frontend_dirs()) ^ decided)}"
    )


@pytest.mark.parametrize("frontend", sorted(_LAZY_ROUTE_APPS))
class TestLazyRouteFrontends:
    def test_pages_are_imported_lazily(self, frontend: str) -> None:
        routes_file, eager_pages = _LAZY_ROUTE_APPS[frontend]
        eager = {path.rsplit("/", 1)[-1] for path in _STATIC_PAGE_IMPORT.findall(_src(frontend, routes_file))}
        assert eager <= eager_pages, (
            f"{frontend}/src/{routes_file} imports {sorted(eager - eager_pages)} eagerly. Export each from "
            f"src/lazyPages.ts as `lazy(() => import(...))` so it loads on first visit; only "
            f"{sorted(eager_pages)} may stay in the entry chunk."
        )

    def test_lazy_pages_file_holds_only_lazy_pages(self, frontend: str) -> None:
        lazy_pages = _src(frontend, "lazyPages.ts")
        lazy_names = _LAZY_EXPORT.findall(lazy_pages)
        assert lazy_names, f"{frontend}/src/lazyPages.ts exports no `lazy(() => import(...))` page"
        assert len(_EXPORT_LINE.findall(lazy_pages)) == len(lazy_names), (
            f"every export of {frontend}/src/lazyPages.ts must be one `export const X = lazy(() => import(\"...\"));` line"
        )

    def test_routes_wrap_each_lazy_page_in_a_skeleton_boundary(self, frontend: str) -> None:
        routes_file, _ = _LAZY_ROUTE_APPS[frontend]
        routes = _src(frontend, routes_file)
        lazy_names = _LAZY_EXPORT.findall(_src(frontend, "lazyPages.ts"))
        assert "LazyRoute" in routes and "@/lazyPages" in routes, (
            f"{frontend}/src/{routes_file} must import its pages from @/lazyPages and wrap them in LazyRoute"
        )
        bare = [name for name in lazy_names if re.search(rf"element\s*(?::|=\{{)\s*\(?\s*<{name}\b", routes)]
        assert not bare, (
            f"{frontend}/src/{routes_file} renders {bare} with no Suspense boundary; wrap each in LazyRoute "
            f"with a fallback shaped like the page, so the shell stays mounted and the user sees a skeleton"
        )

    def test_vite_splits_framework_code_into_vendor_chunks(self, frontend: str) -> None:
        vite = (_REPO_ROOT / frontend / "vite.config.ts").read_text(encoding="utf-8")
        assert "groups: vendorChunkGroups" in vite, (
            f"{frontend}/vite.config.ts must set codeSplitting groups from vendorChunkGroups "
            f"(packages/shared-frontend/src/vite/vendorChunkGroups.ts)"
        )


@pytest.mark.parametrize("frontend", sorted(_EAGER_ROUTE_APPS))
def test_eager_frontend_has_a_reason_and_no_half_done_lazy_pages(frontend: str) -> None:
    assert _EAGER_ROUTE_APPS[frontend].strip(), f"{frontend} is eager with no reason"
    assert not (_REPO_ROOT / frontend / "src" / "lazyPages.ts").exists(), (
        f"{frontend} has a lazyPages.ts: move it from _EAGER_ROUTE_APPS to _LAZY_ROUTE_APPS"
    )
