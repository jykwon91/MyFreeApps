"""HTML to plain text, shared by the job-board adapters and the JD analysis prompt."""
from __future__ import annotations

import html
import re

# A tag opens at ``<`` followed by a letter, ``/``, ``!`` or ``?``; any other ``<``
# ("Salary < $100k") is prose. A comment (``<!--`` to ``-->``) is dropped whole. Group 1
# is a ``/``, group 2 the tag name.
_TAG_START_RE = re.compile(r"<(/?)([A-Za-z]\w*)|<!--|<[!?]")
_BLOCK_TAGS = frozenset(
    {
        "p", "br", "hr", "pre", "div", "section", "article", "header", "footer", "main", "nav", "aside",
        "h1", "h2", "h3", "h4", "h5", "h6",
        "ul", "ol", "li", "dl", "dt", "dd",
        "table", "tr", "td", "th",
        "blockquote", "figure", "form", "fieldset", "address", "details", "summary",
    }
)
_NON_TEXT_CLOSE_RES = {
    name: re.compile(rf"</{name}\s*>", re.IGNORECASE) for name in ("script", "style")
}
_WHITESPACE_RE = re.compile(r"\s{2,}")
# Two or more blank lines, where a "blank" line may hold indentation (pretty-printed markup).
_BLANK_LINES_RE = re.compile(r"\n(?:[ \t]*\n){2,}")
# A numeric character reference that is no code point: 9+ significant decimal digits, 8+
# significant hex digits, or a run of 20+ leading decimal zeros (which can make the
# integer conversion exceed Python's digit limit whatever the value). ``html.unescape`` raises
# ValueError on one past Python's integer-string limit (~4,300 digits).
_OVERSIZED_CHAR_REF_RE = re.compile(r"&#(?:0{20,}[0-9]*|0*[1-9][0-9]{8,}|[xX]0*[1-9a-fA-F][0-9a-fA-F]{7,});?")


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
        if start is None:
            pieces.append(markup[pos:])
            break
        pieces.append(markup[pos : start.start()])
        if start.group().startswith("<!--") and "<!--" not in unclosed:
            close = markup.find("-->", start.start() + 2)
            if close != -1:
                pos = close + 3
                continue
            unclosed.add("<!--")
        end = markup.find(">", start.start() + 1)
        if end == -1:
            pieces.append(markup[start.start() :])
            break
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


def _unescape(text: str) -> str:
    """``html.unescape``, leaving an oversized numeric reference as literal text."""
    return html.unescape(_OVERSIZED_CHAR_REF_RE.sub(lambda m: "&amp;" + m.group()[1:], text))


def html_to_text(markup: str, *, keep_line_breaks: bool = False) -> str:
    """Strip tags, decode entities and collapse whitespace.

    ``<script>`` and ``<style>`` elements are dropped with their content (an
    unclosed one drops only its tag). Block-level tags become spaces so
    adjacent paragraphs and list items don't run their words together; with
    ``keep_line_breaks`` they become newlines instead, runs of blank lines
    shrink to one, and spaces inside a line are left alone (the prompt reads
    paragraph structure). Comments are dropped whole (an unclosed one drops only its opener). A ``<`` that
    doesn't start a tag stays as text.
    Entities are decoded once, after the tags are gone, so an escaped ``&lt;``
    in the text can't turn into a tag and ``&amp;lt;`` reads as the literal
    text ``&lt;``. A no-break space becomes a plain space.
    """
    text = _strip_tags(markup, "\n" if keep_line_breaks else " ")
    text = _unescape(text).replace("\xa0", " ")
    if keep_line_breaks:
        return _BLANK_LINES_RE.sub("\n\n", text).strip()
    return _WHITESPACE_RE.sub(" ", text).strip()


def escaped_html_to_text(escaped_markup: str) -> str:
    """``html_to_text`` for a feed that delivers its HTML entity-escaped.

    Greenhouse's board API sends ``&lt;p&gt;...`` with the text's own entities
    escaped a second time (``&amp;amp;``), so one unescape recovers the markup
    and the second, inside ``html_to_text``, recovers the text.
    """
    return html_to_text(_unescape(escaped_markup))
