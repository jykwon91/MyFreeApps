"""The resume parse worker's provenance warning carries counts, never the resume's own words.

WARNING lines become Sentry events, so the unsourced terms (numbers, employers, names) stay on
the job row the user sees and out of the log.
"""
import logging
from typing import Any

import pytest

from tests.resume_parse_support import upload_and_process

_INVENTED = "Grew revenue 37% at Initech Holdings"


async def test_flagged_provenance_logs_counts_only(
    user_factory: Any, as_user: Any, caplog: pytest.LogCaptureFixture,
) -> None:
    response = {
        "work_history": [{"company": "Test Corp", "title": "Engineer", "bullets": [_INVENTED]}],
        "education": [], "skills": [], "summary": None, "headline": None,
    }
    with caplog.at_level(logging.WARNING, logger="app.workers.resume_parser_worker"):
        await upload_and_process(as_user, await user_factory(), response)

    flagged = [r.getMessage() for r in caplog.records if "provenance flagged" in r.getMessage()]
    assert len(flagged) == 1
    assert "1 item(s)" in flagged[0] and "2 unsourced term(s)" in flagged[0]
    assert "37%" not in caplog.text
    assert "Initech" not in caplog.text
