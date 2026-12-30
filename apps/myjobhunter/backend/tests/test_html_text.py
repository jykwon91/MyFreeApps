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
    assert html_to_text("a<span>b</span>c<link>d<br/>e<h2 class='x'>f") == "abcd e f"


def test_pre_and_table_and_list_wrappers_separate_words() -> None:
    assert html_to_text("<pre>Responsibilities</pre>Build things") == "Responsibilities Build things"
    assert html_to_text("<table><tr><td>Location</td><td>NYC</td></tr><tr><th>Level</th><td>Senior</td></tr></table>") == "Location NYC Level Senior"
    assert html_to_text("<ul><li>A</li></ul>x<ol><li>B</li></ol>y") == "A x B y"


@pytest.mark.parametrize(
    ("markup", "expected"),
    [
        ("<!-- <p>x</p> -->y", "y"),
        ("<!-- a > b -->y", "y"),
        ("<!-- <p>old text</p> --><p>new</p>", "new"),
        ("<!-- <script> -->ok<!-- </script> -->", "ok"),
        ("<!--[if mso]><p>msonly</p><![endif]-->after", "after"),
        ("a<!-->b", "ab"),
        ("a<!--->b", "ab"),
        ("a<!-- unclosed <b>b</b> c", "ab c"),
    ],
)
def test_comments_are_dropped_whole(markup: str, expected: str) -> None:
    assert html_to_text(markup) == expected


def test_an_oversized_numeric_reference_stays_as_text() -> None:
    huge = "&#" + "9" * 5000
    assert html_to_text(f"<p>a {huge} &amp; b &#x41;</p>") == f"a {huge} & b A"
    assert html_to_text("x &#xFFFFFFFFFF; y") == "x &#xFFFFFFFFFF; y"
    assert html_to_text("&#65; &#0000065;") == "A A"


@pytest.mark.parametrize("ref", ["&#" + "0" * 4400 + "65;", "&#" + "0" * 5000 + ";", "&#" + "9" * 5000])
def test_character_references_that_overflow_the_integer_limit_stay_as_text(ref: str) -> None:
    assert html_to_text(f"<p>a {ref} b</p>") == f"a {ref} b"


def test_the_escaped_feed_path_survives_an_oversized_reference() -> None:
    huge = "&#" + "9" * 5000
    assert escaped_html_to_text(f"&lt;p&gt;a {huge} b&lt;/p&gt;") == f"a {huge} b"


def test_references_with_a_few_leading_zeros_still_decode() -> None:
    assert html_to_text("&#0000000065; &#" + "0" * 19 + "65; &#x0000041;") == "A A A"


def test_pretty_printed_table_keeps_at_most_one_blank_line_between_rows() -> None:
    markup = "<table>\n" + "".join(
        f"  <tr>\n    <td>Req {i}</td>\n    <td>Detail {i}</td>\n  </tr>\n" for i in range(2)
    ) + "</table>"
    text = html_to_text(markup, keep_line_breaks=True)
    assert text == "Req 0\n\nDetail 0\n\nReq 1\n\nDetail 1"


def test_nested_lists_keep_at_most_one_blank_line() -> None:
    text = html_to_text("<ul>\n <li>A\n  <ol>\n   <li>B</li>\n  </ol>\n </li>\n</ul>", keep_line_breaks=True)
    assert text == "A\n\nB"
