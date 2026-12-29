"""HTML to plain text for the job-board adapters' descriptions."""
from __future__ import annotations

import html
import re

_BLOCK_TAG_RE = re.compile(r"</?(p|br|li|h[1-6]|div|section|article)[^>]*>", re.IGNORECASE)
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_WHITESPACE_RE = re.compile(r"\s{2,}")


def html_to_text(markup: str) -> str:
    """Strip tags, decode entities and collapse whitespace.

    Block-level tags become spaces so adjacent paragraphs and list items don't
    run their words together. Entities are decoded after the tags are gone, so
    an escaped ``&lt;`` in the text can't turn into a tag.
    """
    text = _BLOCK_TAG_RE.sub(" ", markup)
    text = _HTML_TAG_RE.sub("", text)
    text = html.unescape(text)
    return _WHITESPACE_RE.sub(" ", text).strip()


def escaped_html_to_text(escaped_markup: str) -> str:
    """``html_to_text`` for a feed that delivers its HTML entity-escaped.

    Greenhouse's board API sends ``&lt;p&gt;...`` with the text's own entities
    escaped a second time (``&amp;amp;``), so one unescape recovers the markup
    and the second, inside ``html_to_text``, recovers the text.
    """
    return html_to_text(html.unescape(escaped_markup))
