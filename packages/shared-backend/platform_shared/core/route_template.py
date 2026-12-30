"""Reading a route template (``/calendar/{token}.ics``) against the path a request used."""

from __future__ import annotations

import re
from urllib.parse import quote, unquote

from platform_shared.core.sentry_constants import (
    SECRET_PATH_PARAM_TERMS,
    SECRET_PATH_VALUE_MIN_LENGTH,
)

_PARAMETER = re.compile(r"\{([A-Za-z_][A-Za-z0-9_]*)(?::([A-Za-z_][A-Za-z0-9_]*))?\}")


def parameter_names(template: str) -> list[str]:
    """The path parameter names of ``template``, in order."""
    return [match.group(1) for match in _PARAMETER.finditer(template)]


def is_secret_parameter_name(name: str) -> bool:
    lowered = name.lower()
    return any(term in lowered for term in SECRET_PATH_PARAM_TERMS)


def _template_pattern(template: str) -> re.Pattern[str]:
    """Starlette's own reading of a template: a parameter is one segment, ``:path`` the rest."""
    pieces: list[str] = []
    position = 0
    for match in _PARAMETER.finditer(template):
        pieces.append(re.escape(template[position : match.start()]))
        body = ".+" if match.group(2) == "path" else "[^/]+"
        pieces.append(f"(?P<{match.group(1)}>{body})")
        position = match.end()
    pieces.append(re.escape(template[position:]))
    return re.compile("".join(pieces))


def secret_path_values(template: str, path: str) -> dict[str, str]:
    """The secret-named parameters' values in ``path``, which a request made to ``template``.

    Empty when ``path`` doesn't fit the template, and for a value too short to be a
    capability token.
    """
    match = _template_pattern(template).fullmatch(path)
    if match is None:
        return {}
    return {
        name: value
        for name, value in match.groupdict().items()
        if is_secret_parameter_name(name) and len(unquote(value)) >= SECRET_PATH_VALUE_MIN_LENGTH
    }


def spellings(value: str) -> list[str]:
    """``value`` as a log line, a URL and an exception message might write it, longest first."""
    decoded = unquote(value)
    return sorted({value, decoded, quote(decoded, safe="")}, key=len, reverse=True)
