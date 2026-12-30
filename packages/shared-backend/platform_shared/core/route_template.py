"""Reading a route template (``/calendar/{token}.ics``) for the secrets in its path."""

from __future__ import annotations

import re
from urllib.parse import quote, unquote

from platform_shared.core.sentry_constants import PLAIN_CODE_QUALIFIERS, SECRET_PATH_PARAM_TERMS

_PARAMETER = re.compile(r"\{([A-Za-z_][A-Za-z0-9_]*)(?::([A-Za-z_][A-Za-z0-9_]*))?\}")
# One path segment, and the rest of a path, as they read inside a URL or a line of text:
# they end at whitespace, a quote, the query, a fragment or the end of a sentence.
_SEGMENT = r"[^/\s\"'?#&,;<>)]+"
_REST = r"[^\s\"'?#&,;<>)]+"


def parameter_names(template: str) -> list[str]:
    """The path parameter names of ``template``, in order."""
    return [match.group(1) for match in _PARAMETER.finditer(template)]


def parameter_converters(template: str) -> dict[str, str]:
    """Each path parameter's converter (``int``, ``path``...), ``str`` when it has none."""
    return {match.group(1): match.group(2) or "str" for match in _PARAMETER.finditer(template)}


def is_secret_parameter_name(name: str) -> bool:
    parts = [part for part in re.split(r"[_\-]+", name.lower()) if part]
    if "code" in parts and PLAIN_CODE_QUALIFIERS & set(parts):
        parts.remove("code")
    return any(part in SECRET_PATH_PARAM_TERMS for part in parts)


def unsafe_secret_template_reason(template: str) -> str | None:
    """Why ``template``'s secret parameters can't be found safely in free text, or None.

    The pattern is searched for in every string Sentry sends, so it must start with literal
    text of its own: ``/{token}`` would match every path segment of 8 characters or more
    (``/usr/local/lib`` read as ``/{token}/{token}/...``), and so would ``/{key}/{secret}``
    or ``/{org_id}/{token}``. A secret ``:path`` parameter ends only at the end of the text.
    """
    secrets = [match for match in _PARAMETER.finditer(template) if is_secret_parameter_name(match.group(1))]
    if not secrets:
        return None
    if any(match.group(2) == "path" for match in secrets):
        return "a secret parameter with the path converter matches the rest of any text"
    literal_prefix = _PARAMETER.sub("", template[: secrets[0].start()]).replace("/", "")
    if not literal_prefix:
        return "no literal text before its first secret parameter, so it would match any path segment"
    return None


def secret_search_pattern(template: str) -> re.Pattern[str] | None:
    """A pattern finding ``template``'s path inside any text, a group per secret parameter.

    It is not anchored, so it finds the path whatever the URL puts before it: a host, an
    app's ``root_path`` (``/api``), a mount. None for a template with no secret parameter.
    """
    pieces: list[str] = []
    position = 0
    has_secret = False
    for match in _PARAMETER.finditer(template):
        pieces.append(re.escape(template[position : match.start()]))
        body = _REST if match.group(2) == "path" else _SEGMENT
        if is_secret_parameter_name(match.group(1)):
            has_secret = True
            pieces.append(f"(?P<{match.group(1)}>{body})")
        else:
            pieces.append(body)
        position = match.end()
    pieces.append(re.escape(template[position:]))
    return re.compile("".join(pieces)) if has_secret else None


def spellings(value: str) -> list[str]:
    """``value`` as a log line, a URL and an exception message might write it, longest first."""
    decoded = unquote(value)
    return sorted({value, decoded, quote(decoded, safe="")}, key=len, reverse=True)
