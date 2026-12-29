from app.services.discovery.sources.html_text import escaped_html_to_text, html_to_text


def test_block_tags_do_not_run_words_together() -> None:
    assert html_to_text("<p>One</p><p>Two</p><ul><li>A</li><li>B</li></ul>") == "One Two A B"


def test_entities_decode_after_tags_are_stripped() -> None:
    assert html_to_text("<p>a &lt;b&gt; &amp; c</p>") == "a <b> & c"


def test_escaped_feed_is_unescaped_to_markup_before_stripping() -> None:
    assert escaped_html_to_text("&lt;p&gt;Fish &amp;amp; chips&lt;/p&gt;&lt;p&gt;Next&lt;/p&gt;") == "Fish & chips Next"


def test_escaped_feed_with_nothing_escaped_still_reads_as_text() -> None:
    assert escaped_html_to_text("plain words") == "plain words"
