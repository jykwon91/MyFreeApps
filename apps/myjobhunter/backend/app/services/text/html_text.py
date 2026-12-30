"""HTML to plain text, shared by the job-board adapters and the JD analysis prompt."""
from __future__ import annotations

import html
import re

# A tag opens at ``<`` followed by a letter, ``/``, ``!`` or ``?``; any other ``<``
# ("Salary < $100k") is prose. Group 1 is a ``/``, group 2 the tag name.
_TAG_START_RE = re.compile(r"<(/?)([A-Za-z]\w*)|<[!?]")
_BLOCK_TAGS = frozenset({"p", "br", "li", "h1", "h2", "h3", "h4", "h5", "h6", "div", "section", "article"})
_NON_TEXT_CLOSE_RES = {
    name: re.compile(rf"</{name}\s*>", re.IGNORECASE) for name in ("script", "style")
}
_WHITESPACE_RE = re.compile(r"\s{2,}")
_BLANK_LINES_RE = re.compile(r"\n{3,}")


def _strip_tags(markup: str, separator: str) -> str:
    """One left-to-right pass: drop tags and ``<script>``/``<style>`` content, put
    ``separator`` where a block-level tag was.

    Linear in the input: every ``find``/``search`` either consumes what it
    scanned or is the last one (no ``>`` left, or no closing tag left, which is
    remembered so a run of unclosed ``<script>`` tags doesn't rescan to the end
    each time).
    """
    pieces: list[str] = []
    pos = 0
    unclosed: set[str] = set()
    while True:
        start = _TAG_START_RE.search(markup, pos)
        end = markup.find(">", start.start() + 1) if start else -1
        if end == -1:
            pieces.append(markup[pos:])
            break
        pieces.append(markup[pos : start.start()])
        pos = end + 1
        name = (start.group(2) or "").lower()
        if name in _NON_TEXT_CLOSE_RES and not start.group(1) and name not in unclosed:
            close = _NON_TEXT_CLOSE_RES[name].search(markup, pos)
            if close:
                pos = close.end()
            else:
                unclosed.add(name)
        elif name in _BLOCK_TAGS:
            pieces.append(separator)
    return "".join(pieces)


def html_to_text(markup: str, *, keep_line_breaks: bool = False) -> str:
    """Strip tags, decode entities and collapse whitespace.

    ``<script>`` and ``<style>`` elements are dropped with their content (an
    unclosed one drops only its tag). Block-level tags become spaces so
    adjacent paragraphs and list items don't run their words together; with
    ``keep_line_breaks`` they become newlines instead, runs of blank lines
    shrink to one, and spaces inside a line are left alone (the prompt reads
    paragraph structure). A ``<`` that doesn't start a tag stays as text.
    Entities are decoded once, after the tags are gone, so an escaped ``&lt;``
    in the text can't turn into a tag and ``&amp;lt;`` reads as the literal
    text ``&lt;``. A no-break space becomes a plain space.
    """
    text = _strip_tags(markup, "\n" if keep_line_breaks else " ")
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
