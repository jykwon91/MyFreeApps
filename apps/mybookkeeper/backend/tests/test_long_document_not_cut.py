"""A document too long to read in one go fails with a reason instead of being read in part.

The text sent to Claude used to be cut at a limit without telling anyone, so a
long statement was marked completed with the transactions past the cut missing.
"""
import io
import uuid
from unittest.mock import AsyncMock, patch

import openpyxl
import pytest
from platform_shared.extraction import DocumentTooLongError, ExtractionResponse, ExtractionTruncatedError

from app.core.config import settings
from app.services.extraction import claude_service, document_extraction_service
from app.services.extraction.claude_retry_policy import classify_extraction_failure
from app.models.extraction.extraction_failure_kind import ExtractionFailureKind
from app.services.extraction.extractor_service import extract_text_from_spreadsheet


def _reply() -> ExtractionResponse:
    return ExtractionResponse(
        data={"documents": [{"vendor": "Acme", "amount": "10.00"}]},
        input_tokens=1, output_tokens=1, total_tokens=2, model="test",
    )


def _statement(rows: int) -> str:
    return "date,description,amount\n" + "".join(
        f"2026-01-01,Hardware store purchase {i:06d},{i}.00\n" for i in range(rows)
    )


def _workbook(sheets: int, rows: int) -> bytes:
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for s in range(sheets):
        ws = wb.create_sheet(f"Month {s + 1}")
        for i in range(rows):
            ws.append([f"row {s + 1}-{i}", i])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


async def _read(content: bytes, filename: str, file_type: str) -> AsyncMock:
    send = AsyncMock(return_value=_reply())
    with patch.object(claude_service._extraction, "extract_text", send):
        await document_extraction_service._run_claude_extraction(
            content, filename, "", file_type, None, uuid.uuid4(),  # type: ignore[arg-type]
        )
    return send


async def test_every_row_of_a_year_long_csv_reaches_the_model() -> None:
    send = await _read(_statement(600).encode(), "card.csv", "spreadsheet")

    assert "purchase 000599" in send.await_args.args[1]


async def test_sheets_after_a_long_one_are_read() -> None:
    text = await extract_text_from_spreadsheet(_workbook(sheets=2, rows=600), "ledger.xlsx")

    assert "row 2-599" in text


@pytest.mark.parametrize(("content", "filename"), [
    (_statement(6000).encode(), "card.csv"),
    (_workbook(sheets=3, rows=4000), "ledger.xlsx"),
])
async def test_a_spreadsheet_over_the_limit_is_refused(content: bytes, filename: str) -> None:
    with pytest.raises(DocumentTooLongError):
        await _read(content, filename, "spreadsheet")


async def test_a_long_pdf_is_refused_and_not_reread_by_image() -> None:
    image = AsyncMock()
    with (
        patch.object(
            document_extraction_service, "extract_text_from_pdf",
            AsyncMock(return_value="x" * (settings.max_text_chars + 1)),
        ),
        patch.object(document_extraction_service, "extract_from_image", image),
        patch.object(claude_service._extraction, "extract_text", AsyncMock(return_value=_reply())) as send,
        pytest.raises(DocumentTooLongError),
    ):
        await document_extraction_service._run_claude_extraction(
            b"%PDF", "a.pdf", "application/pdf", "pdf", None, uuid.uuid4(),  # type: ignore[arg-type]
        )

    send.assert_not_awaited()
    image.assert_not_awaited()


async def test_a_record_read_over_the_limit_is_refused() -> None:
    with (
        patch.object(claude_service._extraction, "extract_text", AsyncMock(return_value=_reply())) as send,
        pytest.raises(DocumentTooLongError),
    ):
        await claude_service.run_insurance_policy_extraction(text="x" * (settings.max_text_chars + 1))

    send.assert_not_awaited()


def test_both_queues_say_it_is_too_long_and_do_not_retry() -> None:
    failure = classify_extraction_failure(DocumentTooLongError(100_000))

    assert failure.kind is ExtractionFailureKind.CUT_OFF
    assert failure.retryable is False
    assert issubclass(DocumentTooLongError, ExtractionTruncatedError)
