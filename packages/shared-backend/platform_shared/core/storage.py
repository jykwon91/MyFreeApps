"""MinIO/S3 file storage client.

In production, MinIO runs alongside the app inside Docker Compose. The app
connects to MinIO over the docker-compose network (e.g. ``minio:9000``) for
puts, gets, and deletes — never over the public internet — but presigned
read URLs must be signed against the *public* hostname so the user's
browser can fetch the object directly. ``_DualEndpointStorageClient``
keeps these two endpoints distinct.

Storage is a HARD REQUIREMENT for any consuming app. ``build_storage_client``
raises ``StorageNotConfiguredError`` on missing config; the FastAPI lifespan
verifies bucket reachability at startup and refuses to boot on failure.
Per-request paths therefore never see ``None`` — silent degradation
(``presigned_url=None`` placeholders) is gone. See the MBK PR #201–#204
postmortem for the bug trail this pattern caused.

``download_range`` reads part of an object, for serving media through an API
in answer to an HTTP ``Range`` request.

Async code calls the client through ``platform_shared.core.async_storage``,
which keeps these blocking calls off the event loop.

Apps thin-wrap this module with their own ``app/core/storage.py``:

    from platform_shared.core.storage import (
        StorageClient,
        StorageNotConfiguredError,
        build_storage_client,
    )
    from app.core.config import settings

    _client: StorageClient | None = None

    def get_storage() -> StorageClient:
        global _client
        if _client is None:
            _client = build_storage_client(
                endpoint=settings.minio_endpoint,
                access_key=settings.minio_access_key,
                secret_key=settings.minio_secret_key,
                bucket=settings.minio_bucket,
                public_endpoint=settings.minio_public_endpoint,
                secure=settings.minio_secure,
            )
        return _client
"""
from __future__ import annotations

import io
import logging
import os
import re
import uuid
from datetime import timedelta
from urllib.parse import urlparse

import certifi
import urllib3
from minio import Minio
from minio.deleteobjects import DeleteObject
from minio.error import S3Error

from platform_shared.core.storage_constants import (
    STORAGE_BUCKET_OWNED_CODE,
    STORAGE_CONNECT_TIMEOUT_SECONDS,
    STORAGE_MAX_RETRIES,
    STORAGE_MISSING_OBJECT_CODES,
    STORAGE_POOL_MAXSIZE,
    STORAGE_READ_TIMEOUT_SECONDS,
    STORAGE_RETRY_BACKOFF_FACTOR,
    STORAGE_RETRY_STATUS_CODES,
)
from platform_shared.core.storage_errors import (
    STORAGE_UNAVAILABLE_ERRORS,
    describe_storage_error,
    storage_error_code,
)

logger = logging.getLogger(__name__)

# Any character outside this set is replaced with ``_`` in an object-key
# segment. Deliberately narrow: alphanumerics plus ``. _ -``. This drops path
# separators (``/`` ``\``), whitespace, control characters (NUL, CR, LF),
# and anything else that could reshape the key, poison a downstream
# Content-Disposition header, or (if a key is ever materialized onto a local
# filesystem) traverse directories.
_UNSAFE_KEY_SEGMENT_CHARS = re.compile(r"[^A-Za-z0-9._-]")
_MAX_KEY_SEGMENT_LEN = 200


def sanitize_key_segment(filename: str) -> str:
    """Reduce an arbitrary (user-supplied) filename to a safe object-key segment.

    Object stores treat a key as an opaque string, so ``../`` is not a
    filesystem traversal on the storage side — but the raw filename flows on
    to presigned ``Content-Disposition`` headers and any tooling that later
    writes the object to a local path, where ``/``, ``\\``, control chars, or
    ``..`` are dangerous. This normalizes to ``basename`` + a narrow charset,
    strips leading dots (no ``.``/``..``/dotfiles), bounds the length, and
    falls back to ``"file"`` when nothing safe remains.
    """
    # Take the basename only — drop any directory components under either separator.
    base = filename.replace("\\", "/").rsplit("/", 1)[-1]
    cleaned = _UNSAFE_KEY_SEGMENT_CHARS.sub("_", base).lstrip(".").strip("_")
    cleaned = cleaned[:_MAX_KEY_SEGMENT_LEN]
    return cleaned or "file"


class StorageNotConfiguredError(RuntimeError):
    """Raised when MinIO/S3 storage is required but not configured.

    Distinct from a transient storage outage — this is a deploy-time
    config error. Endpoints that require storage should map this to a
    503 so the operator can distinguish a missing-config from a transient
    blip.

    Lives in ``platform_shared`` so both apps raise (and catch) the same
    class, instead of each app defining its own and pattern-matching on
    string content.
    """


def _parse_endpoint(url: str) -> tuple[str, bool]:
    """Strip scheme from a URL and return (host[:port], secure_flag).

    The ``minio`` Python client expects host:port — not a full URL — and
    a separate ``secure=True/False`` toggle to choose http vs https.
    """
    if "://" in url:
        parsed = urlparse(url)
        secure = parsed.scheme == "https"
        host = parsed.netloc or parsed.path
        return host, secure
    return url, False


def _build_minio_client(
    host: str,
    *,
    access_key: str,
    secret_key: str,
    secure: bool,
) -> Minio:
    """Build a ``minio.Minio`` instance with a pinned region.

    Pin region to ``"us-east-1"`` so the minio-py client never calls
    ``GetBucketLocation`` to discover it. Without this, presign triggers
    a network round-trip to the *public* endpoint just to read the
    region — which (a) is slow even when reachable, (b) hangs forever if
    the public endpoint's TLS is misconfigured (we hit this in prod:
    ``TLSV1_ALERT_INTERNAL_ERROR`` from storage.<domain>). The region
    value is only used in the SigV4 string-to-sign; MinIO accepts any
    value here.

    The HTTP client is built here rather than left to minio-py, whose
    default waits up to 5 minutes per connect/read and retries 5 times — see
    ``storage_constants``. CA handling matches minio-py's default.
    """
    return Minio(
        host,
        access_key=access_key,
        secret_key=secret_key,
        secure=secure,
        region="us-east-1",
        http_client=_build_http_client(),
    )


def _build_http_client() -> urllib3.PoolManager:
    return urllib3.PoolManager(
        timeout=urllib3.Timeout(
            connect=STORAGE_CONNECT_TIMEOUT_SECONDS,
            read=STORAGE_READ_TIMEOUT_SECONDS,
        ),
        maxsize=STORAGE_POOL_MAXSIZE,
        cert_reqs="CERT_REQUIRED",
        ca_certs=os.environ.get("SSL_CERT_FILE") or certifi.where(),
        retries=urllib3.Retry(
            total=STORAGE_MAX_RETRIES,
            backoff_factor=STORAGE_RETRY_BACKOFF_FACTOR,
            status_forcelist=STORAGE_RETRY_STATUS_CODES,
            # MinIO sends ``Retry-After: 120`` with SlowDown and quorum errors;
            # obeying it would hold a storage thread for minutes per call.
            respect_retry_after_header=False,
            # Once retries run out, hand minio-py the last response so it raises
            # ``S3Error`` with MinIO's code (``SlowDown``, ``InternalError``)
            # rather than urllib3's ``MaxRetryError``, which drops it.
            raise_on_status=False,
        ),
    )


class StorageClient:
    """Single-endpoint storage client.

    Used when no separate public endpoint is configured (local dev / tests).
    """

    def __init__(self, client: Minio, bucket: str) -> None:
        self._client = client
        self._bucket = bucket

    @property
    def bucket(self) -> str:
        return self._bucket

    def upload_file(self, key: str, content: bytes, content_type: str) -> str:
        self._client.put_object(
            self._bucket,
            key,
            io.BytesIO(content),
            length=len(content),
            content_type=content_type,
        )
        return key

    def download_file(self, key: str) -> bytes:
        response = self._client.get_object(self._bucket, key)
        try:
            return response.read()
        finally:
            response.close()
            response.release_conn()

    def download_range(self, key: str, offset: int, length: int) -> bytes:
        """Read ``length`` bytes of the object starting at ``offset``.

        Fewer bytes come back when the object ends first. A missing object
        raises ``S3Error`` (``NoSuchKey``), as ``download_file`` does. Used to
        serve media through an API in answer to an HTTP ``Range`` request (see
        ``platform_shared.core.byte_range``). The whole span is buffered in
        memory, so don't pass it an uncapped closed range
        (``cap_closed_ranges=False``), which can be the whole object.

        Raises ``ValueError`` for a negative ``offset`` or a ``length`` below 1:
        minio sends no ``Range`` header for a zero length and would return the
        whole object, and a negative offset makes an invalid header.
        """
        if offset < 0:
            raise ValueError(f"offset must be 0 or more, got {offset}")
        if length <= 0:
            raise ValueError(f"length must be 1 or more, got {length}")
        response = self._client.get_object(self._bucket, key, offset=offset, length=length)
        try:
            return response.read()
        finally:
            response.close()
            response.release_conn()

    def delete_file(self, key: str) -> None:
        """Remove one object. An object already gone counts as removed.

        Any other failure raises, so the caller knows the object is still there.
        """
        try:
            self._client.remove_object(self._bucket, key)
        except S3Error as exc:
            if exc.code not in STORAGE_MISSING_OBJECT_CODES:
                raise

    def delete_files(self, keys: list[str]) -> list[str]:
        """Remove many objects in batched requests. Returns the keys that failed.

        A key MinIO refuses to delete is logged and returned, not raised. A
        failure of a whole request (MinIO unreachable, a 5xx) raises. The result
        iterator ``remove_objects`` returns is lazy: nothing is deleted until it
        is consumed.
        """
        if not keys:
            return []
        failed: list[str] = []
        for error in self._client.remove_objects(
            self._bucket, [DeleteObject(key) for key in keys],
        ):
            logger.warning(
                "MinIO delete_files failed: bucket=%s key=%s code=%s message=%s",
                self._bucket,
                error.name,
                error.code,
                error.message,
            )
            failed.append(error.name)
        return failed

    def list_keys(self, prefix: str) -> list[str]:
        """Keys of every object under ``prefix``, at any depth."""
        return [
            obj.object_name
            for obj in self._client.list_objects(self._bucket, prefix=prefix, recursive=True)
            if obj.object_name is not None
        ]

    def object_exists(self, key: str) -> bool:
        """Whether the object exists. ``False`` only on NoSuchKey.

        Re-raises every other error (network blip, signature mismatch, server
        5xx) so the caller sees a real exception instead of confusing a service
        outage with a missing object. Used by per-request response builders to
        flag orphan attachment rows whose underlying file is gone.
        """
        try:
            self._client.stat_object(self._bucket, key)
        except S3Error as exc:
            if exc.code in STORAGE_MISSING_OBJECT_CODES:
                return False
            raise
        return True

    def generate_presigned_url(
        self,
        key: str,
        expires_in_seconds: int,
        *,
        response_content_disposition: str | None = None,
    ) -> str:
        """Sign a GET URL for ``key`` valid for ``expires_in_seconds``.

        The URL points at whatever endpoint this client was constructed
        with — for ``_DualEndpointStorageClient`` the inner public client
        is used so the browser can reach it.

        When ``response_content_disposition`` is set (e.g.
        ``'attachment; filename="Lease Agreement - tenant signed.pdf"'``),
        the value is signed into the URL via the
        ``response-content-disposition`` S3 query parameter so MinIO emits
        it as a response header on the GET. Browsers honor this for
        filename selection on download.
        """
        return self._client.presigned_get_object(
            self._bucket,
            key,
            expires=timedelta(seconds=expires_in_seconds),
            response_headers=(
                {"response-content-disposition": response_content_disposition}
                if response_content_disposition
                else None
            ),
        )

    def bucket_exists(self) -> bool:
        return self._client.bucket_exists(self._bucket)

    def ensure_bucket(self) -> None:
        """Create the bucket if it doesn't exist. Idempotent.

        Several workers boot at once, so on a fresh bucket more than one can
        pass the existence check and call ``make_bucket``; the ones that lose
        get ``BucketAlreadyOwnedByYou``, which means the bucket is there.
        Every other failure (access denied, MinIO unreachable, a bucket owned
        by someone else) raises so a misconfigured boot fails loudly.
        """
        if self.bucket_exists():
            return
        try:
            self._client.make_bucket(self._bucket)
        except S3Error as exc:
            if exc.code != STORAGE_BUCKET_OWNED_CODE:
                raise

    @staticmethod
    def generate_key(prefix: str, filename: str) -> str:
        """Build a storage object key from a prefix + filename.

        Apps pass their own prefix conventions:
        - MBK passes ``str(organization_id)`` for tenant isolation
        - MJH passes a domain prefix like ``"resumes"`` or ``"applicants"``

        The UUID middle segment ensures uniqueness even if the same
        filename is uploaded twice.

        ``filename`` is untrusted (it comes straight from the client's
        multipart upload), so it is sanitized to a safe key segment here —
        centrally, so no caller can forget. Callers that pass their own
        already-cleaned name lose nothing (the sanitizer is idempotent on
        safe input).
        """
        return f"{prefix}/{uuid.uuid4()}/{sanitize_key_segment(filename)}"


class _DualEndpointStorageClient(StorageClient):
    """Storage client where read/write traffic and presigned-URL signing
    target different endpoints.

    The inner ``Minio`` client (passed to ``__init__``) handles puts/gets/
    deletes over the internal docker network. A second ``Minio`` client
    constructed against the *public* endpoint signs presigned URLs that
    the browser can follow. Object key, bucket, and credentials are
    identical on both sides — only the host differs.
    """

    def __init__(
        self,
        internal_client: Minio,
        public_client: Minio,
        bucket: str,
    ) -> None:
        super().__init__(internal_client, bucket)
        self._public_client = public_client

    def generate_presigned_url(
        self,
        key: str,
        expires_in_seconds: int,
        *,
        response_content_disposition: str | None = None,
    ) -> str:
        return self._public_client.presigned_get_object(
            self._bucket,
            key,
            expires=timedelta(seconds=expires_in_seconds),
            response_headers=(
                {"response-content-disposition": response_content_disposition}
                if response_content_disposition
                else None
            ),
        )


def build_storage_client(
    *,
    endpoint: str,
    access_key: str,
    secret_key: str,
    bucket: str,
    public_endpoint: str | None = None,
    secure: bool = False,
) -> StorageClient:
    """Build a fresh ``StorageClient`` (or ``_DualEndpointStorageClient``).

    Raises ``StorageNotConfiguredError`` if any of ``endpoint``,
    ``access_key``, ``secret_key``, or ``bucket`` is empty.

    When ``public_endpoint`` is set and differs from ``endpoint``, returns
    a ``_DualEndpointStorageClient`` so presigned URLs are signed against
    the public endpoint while puts/gets/deletes go through the internal
    one.

    Caching is the caller's responsibility — apps wrap this with a
    module-level singleton + ``reset_client_cache()`` test helper.

    Bucket existence is NOT verified here. The FastAPI lifespan calls
    ``ensure_bucket()`` at startup; verifying here would re-trigger a
    network round-trip on every cold-cache invocation. Presigning is
    purely cryptographic (HMAC over the URL) and does not require the
    bucket to exist or MinIO to be reachable.
    """
    # Use env-var names in the error so the operator gets a copy-pasteable
    # name to set on the VPS — "MINIO_ENDPOINT" rather than "endpoint".
    missing = [
        name for name, value in (
            ("MINIO_ENDPOINT", endpoint),
            ("MINIO_ACCESS_KEY", access_key),
            ("MINIO_SECRET_KEY", secret_key),
            ("MINIO_BUCKET", bucket),
        ) if not value
    ]
    if missing:
        raise StorageNotConfiguredError(
            "MinIO storage is required but the following env vars are unset: "
            + ", ".join(missing),
        )

    internal_host, internal_secure = _parse_endpoint(endpoint)
    internal_client = _build_minio_client(
        internal_host,
        access_key=access_key,
        secret_key=secret_key,
        secure=internal_secure or secure,
    )

    if public_endpoint and public_endpoint.strip() and public_endpoint != endpoint:
        public_host, public_secure = _parse_endpoint(public_endpoint.strip())
        public_client = _build_minio_client(
            public_host,
            access_key=access_key,
            secret_key=secret_key,
            secure=public_secure,
        )
        return _DualEndpointStorageClient(internal_client, public_client, bucket)

    return StorageClient(internal_client, bucket)


__all__ = [
    "STORAGE_UNAVAILABLE_ERRORS",
    "StorageClient",
    "StorageNotConfiguredError",
    "build_storage_client",
    "describe_storage_error",
    "storage_error_code",
    # Internal helpers re-exported for tests + per-app extensions:
    "_DualEndpointStorageClient",
    "_parse_endpoint",
    "_build_minio_client",
]
