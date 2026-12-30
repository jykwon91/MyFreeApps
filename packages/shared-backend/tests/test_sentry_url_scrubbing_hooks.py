"""``sentry_url_scrubbing``: what a breadcrumb's non-JSON values become."""

from __future__ import annotations

from platform_shared.core.sentry_constants import URL_REPR_MAX_LENGTH, URL_TRUNCATED_MARKER
from platform_shared.core.sentry_url_scrubbing import scrub_breadcrumb_urls


class _Huge:
    def __repr__(self) -> str:
        return "https://h.example/x?q=1 " + "x" * (10 * URL_REPR_MAX_LENGTH)


def test_an_object_with_a_huge_repr_is_cut_before_it_is_scanned() -> None:
    crumb = scrub_breadcrumb_urls({"message": "m", "data": {"blob": _Huge()}}, {})
    assert crumb is not None
    blob = crumb["data"]["blob"]
    assert blob.endswith(URL_TRUNCATED_MARKER)
    assert len(blob) < URL_REPR_MAX_LENGTH + 2 * len(URL_TRUNCATED_MARKER) + 64
    assert blob.startswith("https://h.example/x?q=[Filtered] ")


def test_tuples_sets_and_nested_objects_become_scrubbed_lists_and_text() -> None:
    crumb = scrub_breadcrumb_urls({"data": {"a": (1, {"u": object}), "b": {"k": [None, True]}}}, {})
    assert crumb is not None
    assert crumb["data"] == {"a": [1, {"u": "<class 'object'>"}], "b": {"k": [None, True]}}
