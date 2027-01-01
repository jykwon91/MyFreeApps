"""Presigned PUT URLs sign with the browser-reachable client when the storage has one."""
from __future__ import annotations

from unittest.mock import MagicMock

from platform_shared.core.storage import StorageClient, _DualEndpointStorageClient

from app.services.game.upload_url_signing import UPLOAD_URL_TTL, presigned_put_url


def test_a_dual_endpoint_storage_signs_with_its_public_client() -> None:
    internal, public = MagicMock(), MagicMock()
    public.presigned_put_object.return_value = "https://public.test/signed"
    storage = _DualEndpointStorageClient(internal, public, "bucket")

    assert presigned_put_url(storage, "pending/a.png") == "https://public.test/signed"
    public.presigned_put_object.assert_called_once_with("bucket", "pending/a.png", expires=UPLOAD_URL_TTL)
    internal.presigned_put_object.assert_not_called()


def test_a_single_endpoint_storage_signs_with_its_own_client() -> None:
    client = MagicMock()
    client.presigned_put_object.return_value = "https://only.test/signed"

    assert presigned_put_url(StorageClient(client, "bucket"), "k") == "https://only.test/signed"
    client.presigned_put_object.assert_called_once_with("bucket", "k", expires=UPLOAD_URL_TTL)
