"""The secret-bearing routes of the running app, and the redaction they allow.

``register_secret_path_routes(app)`` runs when the app boots (the shared lifespan
does it right after Sentry is initialised), so the hooks in ``sentry_path_scrubbing``
know every route with a secret in its path whether or not Sentry has named a request
after its route yet. In production it hasn't: the app's routes exist before Sentry
starts, so a request keeps the name of its URL until it ends, and every span that
finishes meanwhile copies that name.
"""

from __future__ import annotations

import re
from urllib.parse import unquote

from fastapi import FastAPI

from platform_shared.core.mounted_routes import flat_routes
from platform_shared.core.route_template import (
    secret_search_pattern,
    spellings,
    unsafe_secret_template_reason,
)
from platform_shared.core.sentry_constants import (
    SECRET_PATH_VALUE_MIN_LENGTH,
    SECRET_TEXT_VALUE_MIN_LENGTH,
)

_registered: tuple[re.Pattern[str], ...] = ()


class UnsafeSecretPathRouteError(RuntimeError):
    """A route's secret path parameter can't be scrubbed safely: boot fails, rather than
    sending the secret or rewriting every path in what Sentry is sent."""


def register_secret_path_routes(app: FastAPI) -> None:
    """Remember the path pattern of each of ``app``'s routes that has a secret parameter.

    Raises:
        UnsafeSecretPathRouteError: a route has a secret parameter whose pattern would match
            unrelated text (see ``unsafe_secret_template_reason``). Give the route a whole
            literal path segment before the parameter, or a name that isn't a secret's.
    """
    global _registered
    templates = {path for route in flat_routes(app) if isinstance(path := getattr(route, "path", None), str)}
    unsafe = [f"{template}: {reason}" for template in sorted(templates) if (reason := unsafe_secret_template_reason(template))]
    if unsafe:
        raise UnsafeSecretPathRouteError("; ".join(unsafe))
    patterns = (secret_search_pattern(template) for template in sorted(templates))
    _registered = tuple(pattern for pattern in patterns if pattern is not None)


def registered_pattern_count() -> int:
    return len(_registered)


def _secret_groups(match: re.Match[str]) -> list[tuple[str, int, int]]:
    """Each secret group of a match with a value long enough to be a token, as (name, start, end)."""
    return [
        (name, *match.span(name))
        for name in match.re.groupindex
        if len(unquote(match.group(name))) >= SECRET_PATH_VALUE_MIN_LENGTH
    ]


def _placeholders(match: re.Match[str]) -> str:
    pieces: list[str] = []
    position = match.start()
    for name, start, end in _secret_groups(match):
        pieces.append(match.string[position:start])
        pieces.append(f"{{{name}}}")
        position = end
    pieces.append(match.string[position : match.end()])
    return "".join(pieces)


def redact_paths(text: str) -> str:
    """``text`` with the secret value of every registered route's path in it replaced by ``{name}``."""
    for pattern in _registered:
        text = pattern.sub(_placeholders, text)
    return text


def secret_values(text: str) -> dict[str, str]:
    """The secret values of the registered routes' paths in ``text``, by parameter name."""
    return {
        name: match.group(name)
        for pattern in _registered
        for match in pattern.finditer(text)
        for name, _start, _end in _secret_groups(match)
    }


def value_replacements(values: dict[str, str]) -> dict[str, str]:
    """Each spelling of each value long enough for free text, mapped to its placeholder, longest first."""
    replacements = {
        spelling: f"{{{name}}}"
        for name, value in values.items()
        if len(unquote(value)) >= SECRET_TEXT_VALUE_MIN_LENGTH
        for spelling in spellings(value)
    }
    return dict(sorted(replacements.items(), key=lambda item: len(item[0]), reverse=True))
