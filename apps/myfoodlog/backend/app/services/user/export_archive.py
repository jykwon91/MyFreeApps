"""The zip of a user's data export, streamed: ``export.json``, each photo in both sizes, then a manifest.

Bytes flow to the client as each photo is read from storage, so memory holds one photo at a time, not the
archive. The database is read before streaming starts and its connection is handed back, so a slow download
can't hold it. A photo that can't be read, or that comes after the overall deadline, is left out and named
in ``export-manifest.json`` (``complete`` is false): never silently dropped, and the zip stays valid. Photos are
stored as they are (a JPEG doesn't compress); the JSON is deflated. Archives may pass 4 GB, so entries are zip64. At most ``EXPORT_MAX_CONCURRENT`` run at once per process.
"""
import json
import logging
import stat
import time
import weakref
from collections.abc import AsyncIterator
from datetime import datetime, timezone

from platform_shared.core import async_storage
from platform_shared.core.storage import StorageClient, storage_error_code
from stream_zip import NO_COMPRESSION_64, ZIP_64, async_stream_zip

from app.core.export_archive_plan import ExportArchivePlan
from app.core.export_slots import ExportSlot
from app.core.food_log_constants import EXPORT_STREAM_CHUNK_BYTES, EXPORT_TIMEOUT_SECONDS
from app.core.missing_export_file import MissingExportFile

logger = logging.getLogger(__name__)

EXPORT_JSON_NAME = "export.json"
EXPORT_MANIFEST_NAME = "export-manifest.json"
_FILE_MODE = stat.S_IFREG | 0o600
_TIMEOUT_REASON = "timeout"


def photo_path(media_id: object, name: str, content_type: str) -> str:
    extension = "png" if content_type == "image/png" else "jpg"
    return f"media/{media_id}/{name}.{extension}"


async def _chunks(content: bytes) -> AsyncIterator[bytes]:
    for start in range(0, len(content), EXPORT_STREAM_CHUNK_BYTES):
        yield content[start : start + EXPORT_STREAM_CHUNK_BYTES]


def _manifest(included: list[str], missing: list[MissingExportFile]) -> str:
    return json.dumps(
        {
            "complete": not missing,
            "included_files": included,
            "missing_files": [{"path": file.path, "reason": file.reason} for file in missing],
        },
        indent=2,
    )


async def _members(
    plan: ExportArchivePlan, storage: StorageClient, deadline: float,
) -> AsyncIterator[tuple[str, datetime, int, object, AsyncIterator[bytes]]]:
    now = datetime.now(timezone.utc)
    yield EXPORT_JSON_NAME, now, _FILE_MODE, ZIP_64, _chunks(plan.export_json.encode())
    included: list[str] = []
    missing: list[MissingExportFile] = []
    for photo in plan.photos:
        for name, key in (("photo", photo.storage_key), ("thumb", photo.thumb_key)):
            path = photo_path(photo.media_id, name, photo.content_type)
            if time.monotonic() >= deadline:
                missing.append(MissingExportFile(path, _TIMEOUT_REASON))
                continue
            try:
                content = await async_storage.download_file(storage, key)
            except Exception as exc:  # noqa: BLE001 - any storage failure leaves this one file out, and says so
                code = storage_error_code(exc)
                logger.error("export: photo unreadable: media_id=%s file=%s code=%s", photo.media_id, name, code)
                missing.append(MissingExportFile(path, code))
                continue
            included.append(path)
            yield path, now, _FILE_MODE, NO_COMPRESSION_64, _chunks(content)
    yield EXPORT_MANIFEST_NAME, now, _FILE_MODE, ZIP_64, _chunks(_manifest(included, missing).encode())


async def _streamed(plan: ExportArchivePlan, storage: StorageClient, slot: ExportSlot) -> AsyncIterator[bytes]:
    deadline = time.monotonic() + EXPORT_TIMEOUT_SECONDS
    try:
        async for chunk in async_stream_zip(_members(plan, storage, deadline)):
            yield chunk
    finally:
        slot.release()


def stream_archive(plan: ExportArchivePlan, storage: StorageClient, slot: ExportSlot) -> AsyncIterator[bytes]:
    """The zip's bytes, produced as the photos are read; ``slot`` is released when the stream ends.

    ``EXPORT_TIMEOUT_SECONDS`` is the whole export's budget, checked before each photo: what is left when it
    runs out is listed in the manifest. A read already started is bounded by the storage client's timeouts, not
    cut short here (a thread running a storage call can't be stopped). If the response is dropped before the
    stream starts, the slot is released when the generator is collected.
    """
    stream = _streamed(plan, storage, slot)
    weakref.finalize(stream, slot.release)
    return stream
