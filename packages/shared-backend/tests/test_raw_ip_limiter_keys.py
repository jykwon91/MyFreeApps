"""The raw-IP limiter scanner flags limiter keys, and only limiter keys."""
from __future__ import annotations

import textwrap

import pytest

from tests.raw_ip_limiter_keys import raw_ip_limiter_lines


def _lines(source: str) -> list[int]:
    return raw_ip_limiter_lines(textwrap.dedent(source))


@pytest.mark.parametrize(
    "source",
    [
        """
        async def dep(request):
            limiter.check(get_client_ip(request))
        """,
        """
        async def dep(request):
            limiter.check(f"plaid-webhook:{get_client_ip(request)}")
        """,
        """
        async def dep(request):
            ip = get_client_ip(request)
            limiter.check(ip)
        """,
        """
        async def dep(request):
            client_ip = get_client_ip(request)
            key = f"admin:{client_ip}"
            if limiter.retry_after_seconds(key) is not None:
                raise TooMany()
        """,
        """
        async def dep(request):
            limiter, key = limits.anonymous, get_client_ip(request)
            charge = lambda: limiter.check(key)
        """,
        """
        async def dep(request):
            check_with_retry_after(vote_limiter, f"vote:{get_client_ip(request)}")
        """,
        """
        async def dep(request):
            limiter.check(key=get_client_ip(request))
        """,
        """
        async def dep(request):
            limiter.check(request.client.host)
        """,
        """
        async def dep(request):
            host = request.client.host if request.client else "unknown"
            limiter.check(host)
        """,
        """
        async def dep(request):
            forwarded = request.headers.get("X-Forwarded-For", "").split(",")[0]
            limiter.check(forwarded)
        """,
        """
        async def dep(request):
            limiter.check(request.headers["x-real-ip"])
        """,
        """
        from platform_shared.core.request_utils import get_client_ip as client_ip_of

        async def dep(request):
            limiter.check(client_ip_of(request))
        """,
        """
        async def dep(request):
            limiter.check(network_of(get_client_ip(request), ipv6_prefix=128))
        """,
        """
        async def dep(request):
            limiter.check(network_of(get_client_ip(request), ipv6_prefix=64))
        """,
        """
        limiter.check(get_client_ip(startup_request))
        """,
        """
        KEY = get_client_ip(startup_request)

        async def dep():
            limiter.check(KEY)
        """,
        """
        async def dep(request):
            key = "login:"
            key += get_client_ip(request)
            limiter.check(key)
        """,
        """
        async def dep(request):
            host, _port = request.scope["client"]
            limiter.check(host)
        """,
        """
        async def dep(request):
            limiter.check(request.scope.get("client", ("unknown", 0))[0])
        """,
        """
        async def dep(request):
            limiter.check(getattr(request.client, "host", "unknown"))
        """,
    ],
    ids=[
        "direct", "f-string", "variable", "variable-chain", "tuple-into-lambda", "mga-helper", "keyword",
        "client-host", "client-host-variable", "forwarded-for-get", "real-ip-subscript", "import-alias",
        "network-of-128", "network-of-64", "module-level", "module-level-variable", "augmented-assignment",
        "scope-client", "scope-get-client", "getattr-client-host",
    ],
)
def test_a_raw_ip_limiter_key_is_flagged(source: str) -> None:
    assert _lines(source)


@pytest.mark.parametrize(
    "source",
    [
        """
        async def dep(request):
            limiter.check(client_network_key(request))
        """,
        """
        async def dep(request):
            limiter.check(client_wide_network_key(request))
        """,
        """
        from platform_shared.core.client_network import client_network_key as network_key

        async def dep(request):
            limiter.check(network_key(request))
        """,
        """
        async def dep(request):
            limiter.check(request)
        """,
        """
        async def dep(request):
            token = request.headers.get("X-Turnstile-Token", "")
            limiter.check(token)
        """,
        """
        async def one(request):
            ip = get_client_ip(request)
            log(ip)

        async def two(request):
            ip = client_network_key(request)
            limiter.check(ip)
        """,
        """
        async def dep(request, db):
            try:
                limiter.check(client_network_key(request))
            except HTTPException:
                await log_event(db, metadata={"ip": get_client_ip(request)})
                raise
        """,
        """
        async def dep(request):
            client_ip = get_client_ip(request)
            limit_key = client_network_key(request)
            if limiter.retry_after_seconds(limit_key) is not None:
                logger.warning("blocked ip=%s", client_ip)
            await verify(token, client_ip, secret_key=secret)
            limiter.check(limit_key)
        """,
        """
        async def dep(request, ctx):
            limiter.check(f"export:{ctx.user_id}")
            ip = get_client_ip(request)
            await service.submit(ip=ip)
        """,
        """
        async def dep(request):
            limiter.check(f"{request.scope['path']}:{getattr(request.state, 'user_id')}")
        """,
    ],
    ids=[
        "network-key", "wide-network-key", "safe-import-alias", "request-object", "other-header",
        "same-name-in-another-function", "audit-row", "log-and-turnstile", "user-key",
        "other-scope-and-getattr",
    ],
)
def test_audit_logging_and_network_keys_are_not_flagged(source: str) -> None:
    assert _lines(source) == []


def test_the_line_of_the_limiter_call_is_reported() -> None:
    source = """
    async def dep(request):
        ip = get_client_ip(request)
        log(ip)
        limiter.check(ip)
    """
    assert _lines(source) == [5]
