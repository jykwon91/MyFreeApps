"""HTML to plain text, shared by the job-board adapters and the JD analysis prompt."""
from __future__ import annotations

import html
import re

_BLOCK_TAG_RE = re.compile(r"</?(p|br|li|h[1-6]|div|section|article)[^>]*>", re.IGNORECASE)
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_NON_TEXT_ELEMENT_RE = re.compile(r"<(script|style)\b[^>]*>.*?</\1\s*>", re.IGNORECASE | re.DOTALL)
_WHITESPACE_RE = re.compile(r"\s{2,}")
_BLANK_LINES_RE = re.compile(r"\n{3,}")


def html_to_text(markup: str, *, keep_line_breaks: bool = False) -> str:
    """Strip tags, decode entities and collapse whitespace.

    ``<script>`` and ``<style>`` elements are dropped with their content. Block-level
    tags become spaces so adjacent paragraphs and list items don't run their
    words together; with ``keep_line_breaks`` they become newlines instead, runs
    of blank lines shrink to one, and spaces inside a line are left alone (the
    prompt reads paragraph structure). Entities are decoded once, after the
    tags are gone, so an escaped ``&lt;`` in the text can't turn into a tag
    and ``&amp;lt;`` reads as the literal text ``&lt;``. A no-break space
    becomes a plain space.
    """
    text = _NON_TEXT_ELEMENT_RE.sub("", markup)
    text = _BLOCK_TAG_RE.sub("\n" if keep_line_breaks else " ", text)
    text = _HTML_TAG_RE.sub("", text)
    text = html.unescape(text).replace("\xa0", " ")
    if keep_line_breaks:
        return _BLANK_LINES_RE.sub("\n\n", text).strip()
    return _WHITESPACE_RE.sub(" ", text).strip()


def escaped_html_to_text(escaped_markup: str) -> str:
    """``html_to_text`` for a feed that delivers its HTML entity-escaped.

    Greenhouse's board API sends ``&lt;p&gt;...`` with the text's own entities
    escaped a second time (``&amp;amp;``), so one unescape recovers the markup
    and the second, inside ``html_to_text``, recovers the text.
    """
    return html_to_text(html.unescape(escaped_markup))
