import pytest

from app.services.text.html_text import escaped_html_to_text, html_to_text


def test_block_tags_do_not_run_words_together() -> None:
    assert html_to_text("<p>One</p><p>Two</p><ul><li>A</li><li>B</li></ul>") == "One Two A B"


@pytest.mark.parametrize("tag", ["p", "li", "div", "section", "article", "h1", "h6"])
def test_every_block_tag_separates_words(tag: str) -> None:
    assert html_to_text(f"<{tag}>One</{tag}><{tag}>Two</{tag}>") == "One Two"


def test_br_separates_words() -> None:
    assert html_to_text("One<br>Two<BR/>Three") == "One Two Three"


def test_entities_decode_after_tags_are_stripped() -> None:
    assert html_to_text("<p>a &lt;b&gt; &amp; c</p>") == "a <b> & c"


def test_escaped_feed_is_unescaped_to_markup_before_stripping() -> None:
    assert escaped_html_to_text("&lt;p&gt;Fish &amp;amp; chips&lt;/p&gt;&lt;p&gt;Next&lt;/p&gt;") == "Fish & chips Next"


def test_escaped_feed_with_nothing_escaped_still_reads_as_text() -> None:
    assert escaped_html_to_text("plain words") == "plain words"


def test_entities_decode_exactly_once() -> None:
    assert html_to_text("<p>&amp;lt;b&amp;gt;</p>") == "&lt;b&gt;"
    assert html_to_text("<p>&amp;amp;</p>") == "&amp;"


def test_numeric_and_named_entities_decode() -> None:
    assert html_to_text("<p>&copy; &mdash; &#8217; &#x27; &quot;q&quot;</p>") == "© — ’ ' \"q\""


def test_no_break_space_becomes_a_plain_space() -> None:
    assert html_to_text("<p>a&nbsp;b</p>") == "a b"


def test_script_and_style_content_is_dropped() -> None:
    markup = "<p>x</p><script type='text/javascript'>var a = 1;</script><STYLE>p { color: red }</STYLE><p>y</p>"
    assert html_to_text(markup) == "x y"
    assert html_to_text(markup, keep_line_breaks=True) == "x\n\ny"


def test_inline_tags_do_not_split_words() -> None:
    assert html_to_text("<strong>engineer</strong>.") == "engineer."


def test_collapsed_mode_squeezes_all_whitespace() -> None:
    assert html_to_text("<p>a   b</p>\n\n<p>c</p>") == "a b c"


def test_line_break_mode_keeps_paragraphs_and_caps_blank_lines() -> None:
    assert html_to_text("<p>One</p>\n\n\n\n<p>Two</p><br/>x<br>y", keep_line_breaks=True) == "One\n\nTwo\n\nx\ny"
    assert html_to_text("<ul><li>A</li><li>B</li></ul>", keep_line_breaks=True) == "A\n\nB"


def test_line_break_mode_leaves_spaces_inside_a_line() -> None:
    assert html_to_text("<p>a   b</p>", keep_line_breaks=True) == "a   b"


def test_a_less_than_sign_in_prose_is_text_not_a_tag() -> None:
    assert html_to_text("<p>Salary < $100k and > $50k, 3<4</p>") == "Salary < $100k and > $50k, 3<4"


def test_an_unclosed_script_or_style_drops_only_its_tag() -> None:
    assert html_to_text("a<script>b<style>c") == "abc"


def test_a_tag_with_no_closing_bracket_is_left_as_text() -> None:
    assert html_to_text("<p>a</p> <b unfinished") == "a <b unfinished"


def test_block_tags_match_whole_names_only() -> None:
    assert html_to_text("a<pre>b</pre>c<br/>d<h2 class='x'>e") == "abc d e"
