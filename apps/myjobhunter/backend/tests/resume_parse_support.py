"""Run one resume upload through the API and the parse worker, with storage, text extraction and Claude stubbed."""
from __future__ import annotations

import io
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

from app.workers.resume_parser_worker import process_one


def make_fake_storage(text_bytes: bytes) -> MagicMock:
    storage = MagicMock()
    storage.generate_key.return_value = "resumes/fake-uuid/resume.pdf"
    storage.upload_file.return_value = "resumes/fake-uuid/resume.pdf"
    storage.generate_presigned_url.return_value = "https://example.com/presigned/resume.pdf"
    storage.download_file.return_value = text_bytes
    return storage


async def upload_and_process(as_user: Any, user: dict, claude_response: dict) -> str:
    """Upload a resume through the API, run the worker once, return the job id."""
    pdf_bytes = b"%PDF-1.4 placeholder"
    resume_text = "Jane Doe\nEngineer\n"
    fake_storage = make_fake_storage(pdf_bytes)

    async with (await as_user(user)) as authed:
        with patch("app.services.jobs.resume_upload_service.get_storage", return_value=fake_storage):
            resp = await authed.post(
                "/resumes",
                files={"file": ("resume.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
            )
    assert resp.status_code == 201

    with (
        patch("app.workers.resume_parser_worker.get_storage", return_value=fake_storage),
        patch(
            "app.workers.resume_parser_worker.extract_text",
            AsyncMock(return_value=(resume_text, len(resume_text))),
        ),
        patch(
            "app.workers.resume_parser_worker.extract_resume",
            AsyncMock(return_value=claude_response),
        ),
    ):
        assert await process_one() is True
    return resp.json()["id"]
