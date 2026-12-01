"""Production runs SERVE_ONLY=true and its phone app has no sign-in: reports still have to arrive."""
import uuid

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system.client_error_report import ClientErrorReport


async def test_a_signed_out_report_is_stored_in_serve_only_mode(
    serve_only_client: AsyncClient, db: AsyncSession,
) -> None:
    marker = f"serve-only-{uuid.uuid4()}"
    response = await serve_only_client.post(
        "/errors", json={"platform": "android", "kind": "handled", "message": marker},
    )
    assert response.status_code == 204, response.text
    [report] = (await db.execute(select(ClientErrorReport).where(ClientErrorReport.message == marker))).scalars().all()
    assert report.user_id is None
