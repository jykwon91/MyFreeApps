"""The CSV text inside an upload: a ``.csv``, or LinkedIn's export ``.zip``."""
from __future__ import annotations

import io
import zipfile
import zlib
from pathlib import PurePosixPath

from app.core import linkedin_connection_messages as messages
from app.core.linkedin_connection_limits import CONNECTIONS_CSV_MAX_BYTES, CONNECTIONS_CSV_NAME
from app.services.people.connections_file_error import ConnectionsFileError


def read_connections_text(filename: str, content: bytes) -> str:
    """Raise ``ConnectionsFileError`` for anything but a readable CSV or export zip."""
    suffix = PurePosixPath(filename.lower()).suffix
    if suffix == ".zip":
        content = _read_from_zip(content)
    elif suffix != ".csv":
        raise ConnectionsFileError(messages.WRONG_TYPE, status_code=415)
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ConnectionsFileError(messages.NOT_UTF8) from exc


def _read_from_zip(content: bytes) -> bytes:
    """Only ``Connections.csv`` is opened, and never past the unzipped size cap."""
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            member = next(
                (
                    info for info in archive.infolist()
                    if PurePosixPath(info.filename).name.lower() == CONNECTIONS_CSV_NAME
                ),
                None,
            )
            if member is None:
                raise ConnectionsFileError(messages.NO_CSV_IN_ZIP)
            if member.file_size > CONNECTIONS_CSV_MAX_BYTES:
                raise ConnectionsFileError(messages.CSV_TOO_LARGE, status_code=413)
            with archive.open(member) as handle:
                data = handle.read(CONNECTIONS_CSV_MAX_BYTES + 1)
    # RuntimeError: password-protected. NotImplementedError: unknown compression.
    except (zipfile.BadZipFile, zlib.error, EOFError, RuntimeError, NotImplementedError) as exc:
        raise ConnectionsFileError(messages.BAD_ZIP) from exc
    if len(data) > CONNECTIONS_CSV_MAX_BYTES:
        raise ConnectionsFileError(messages.CSV_TOO_LARGE, status_code=413)
    return data
