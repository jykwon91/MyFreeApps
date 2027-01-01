from app.services.extraction.jd_url_parser import ExtractedJD
from app.services.job_analysis.extracted_jd_text import join_extracted_text


def _jd(description_html: str | None) -> ExtractedJD:
    return ExtractedJD(
        title="Backend Engineer", company="Acme", company_website=None, company_logo_url=None,
        location="Austin, TX", description_html=description_html, requirements_text="Python",
        summary=None, source_url="https://example.com/jobs/1",
    )


def test_description_keeps_paragraph_breaks_and_decodes_entities_once() -> None:
    text = join_extracted_text(_jd("<p>Fish &amp; chips</p><ul><li>A &amp;lt; B</li></ul><script>x()</script>"))

    assert text == (
        "Title: Backend Engineer\n\nCompany: Acme\n\nLocation: Austin, TX\n\n"
        "Description:\nFish & chips\n\nA &lt; B\n\nRequirements:\nPython"
    )
