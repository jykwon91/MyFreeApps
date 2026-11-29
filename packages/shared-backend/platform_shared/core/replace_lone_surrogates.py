"""Make text encodable as UTF-8 by replacing the lone surrogates a ``str`` can hold."""
from __future__ import annotations

import re

_LONE_SURROGATE = re.compile("[\ud800-\udfff]")
_REPLACEMENT = "�"


def replace_lone_surrogates(text: str) -> str:
    """``text`` with each lone surrogate (``"\\ud800"``, not encodable as UTF-8) replaced by U+FFFD.

    Text that did not come in through a request (those are cleaned before they
    are parsed, see ``JsonBodySurrogateMiddleware``) can hold one too: a file
    name Python decoded with ``surrogateescape``, say.
    """
    return _LONE_SURROGATE.sub(_REPLACEMENT, text)


__all__ = ["replace_lone_surrogates"]
