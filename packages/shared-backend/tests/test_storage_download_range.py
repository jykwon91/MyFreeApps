"""``StorageClient.download_range`` reads part of an object and always frees the connection."""
from __future__ import annotations

from unittest.mock import MagicMock

import pytest
from minio.error import S3Error

from platform_shared.core.storage import StorageClient
from tests.conftest import make_s3_error


def _client(response: MagicMock | None = None, error: S3Error | None = None) -> tuple[StorageClient, MagicMock]:
    minio = MagicMock()
    if error is not None:
        minio.get_object.side_effect = error
    else:
        minio.get_object.return_value = response
    return StorageClient(minio, "bucket"), minio


def test_passes_the_offset_and_length_through_and_returns_the_bytes() -> None:
    response = MagicMock()
    response.read.return_value = b"abc"
    client, minio = _client(response)

    assert client.download_range("k", 10, 3) == b"abc"
    minio.get_object.assert_called_once_with("bucket", "k", offset=10, length=3)


def test_releases_the_connection_after_a_read() -> None:
    response = MagicMock()
    response.read.return_value = b"abc"
    client, _ = _client(response)

    client.download_range("k", 0, 3)

    response.close.assert_called_once_with()
    response.release_conn.assert_called_once_with()


def test_releases_the_connection_when_the_read_fails() -> None:
    response = MagicMock()
    response.read.side_effect = OSError("connection reset")
    client, _ = _client(response)

    with pytest.raises(OSError, match="connection reset"):
        client.download_range("k", 0, 3)

    response.close.assert_called_once_with()
    response.release_conn.assert_called_once_with()


def test_a_missing_object_raises_no_such_key() -> None:
    client, _ = _client(error=make_s3_error("NoSuchKey", "k"))

    with pytest.raises(S3Error) as exc_info:
        client.download_range("k", 0, 3)

    assert exc_info.value.code == "NoSuchKey"


@pytest.mark.parametrize(("offset", "length"), [(-1, 3), (0, 0), (0, -5)], ids=["negative-offset", "zero-length", "negative-length"])
def test_an_invalid_offset_or_length_raises_before_any_request(offset: int, length: int) -> None:
    client, minio = _client(MagicMock())

    with pytest.raises(ValueError):
        client.download_range("k", offset, length)

    minio.get_object.assert_not_called()
