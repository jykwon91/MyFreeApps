"""``StorageClient.ensure_bucket`` is safe for several workers booting at once."""
from __future__ import annotations

from unittest.mock import MagicMock

import pytest
from minio.error import S3Error

from platform_shared.core.storage import StorageClient
from tests.conftest import make_s3_error


def _client(*, exists: bool, make_bucket_error: S3Error | None = None) -> tuple[StorageClient, MagicMock]:
    minio = MagicMock()
    minio.bucket_exists.return_value = exists
    minio.make_bucket.side_effect = make_bucket_error
    return StorageClient(minio, "bucket"), minio


def test_creates_a_missing_bucket() -> None:
    client, minio = _client(exists=False)
    client.ensure_bucket()
    minio.make_bucket.assert_called_once_with("bucket")


def test_leaves_an_existing_bucket_alone() -> None:
    client, minio = _client(exists=True)
    client.ensure_bucket()
    minio.make_bucket.assert_not_called()


def test_losing_the_creation_race_is_success() -> None:
    client, _ = _client(exists=False, make_bucket_error=make_s3_error("BucketAlreadyOwnedByYou"))
    client.ensure_bucket()


@pytest.mark.parametrize("code", ["AccessDenied", "BucketAlreadyExists", "SlowDown"])
def test_any_other_creation_failure_still_raises(code: str) -> None:
    client, _ = _client(exists=False, make_bucket_error=make_s3_error(code))
    with pytest.raises(S3Error) as exc_info:
        client.ensure_bucket()
    assert exc_info.value.code == code
