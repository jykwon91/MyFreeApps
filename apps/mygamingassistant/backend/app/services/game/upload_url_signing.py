"""Presigned PUT URLs for browser uploads to the object store."""
from __future__ import annotations

from datetime import timedelta

from platform_shared.core.storage import StorageClient, _DualEndpointStorageClient

# Long enough for the browser to finish the upload, short enough to limit a leaked URL's exposure.
UPLOAD_URL_TTL = timedelta(minutes=15)


def presigned_put_url(storage: StorageClient, key: str) -> str:
    """Sign a PUT URL for ``key``, with the public client when the storage has one.

    The public client signs against the host the browser can reach; the internal
    client's host only resolves inside the docker network.
    """
    client = storage._public_client if isinstance(storage, _DualEndpointStorageClient) else storage._client
    return client.presigned_put_object(storage.bucket, key, expires=UPLOAD_URL_TTL)
