"""The limiter scanner reads module-level limiters and the plain ones charged on a client network."""
from __future__ import annotations

import textwrap
from pathlib import Path

from tests.network_limiter_scan import client_network_limiters, plain_limiters_on_a_network_key


def _app(tmp_path: Path, files: dict[str, str]) -> Path:
    root = tmp_path / "app"
    for name, source in files.items():
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(textwrap.dedent(source), encoding="utf-8")
    return root


def test_a_plain_limiter_charged_with_the_network_key_is_flagged(tmp_path: Path) -> None:
    root = _app(tmp_path, {"api/votes.py": """
        vote_limiter = RateLimiter(max_attempts=5, window_seconds=60)

        async def dep(request):
            vote_limiter.check(f"vote:{client_network_key(request)}")
    """})
    assert plain_limiters_on_a_network_key(root) == {("app.api.votes", "vote_limiter")}


def test_a_key_held_in_a_variable_is_followed(tmp_path: Path) -> None:
    root = _app(tmp_path, {"api/votes.py": """
        vote_limiter = RateLimiter(max_attempts=5, window_seconds=60)

        async def dep(request):
            network = client_network_key(request)
            key = f"vote:{network}"
            vote_limiter.try_acquire(key)
    """})
    assert plain_limiters_on_a_network_key(root) == {("app.api.votes", "vote_limiter")}


def test_a_limiter_imported_into_another_module_is_followed(tmp_path: Path) -> None:
    root = _app(tmp_path, {
        "core/rate_limit.py": "export_limiter = RateLimiter(max_attempts=5, window_seconds=60)\n",
        "api/exports.py": """
            from app.core import rate_limit

            async def dep(request):
                rate_limit.export_limiter.check(client_wide_network_key(request))
        """,
    })
    assert plain_limiters_on_a_network_key(root) == {("app.core.rate_limit", "export_limiter")}


def test_plain_limiters_on_other_keys_are_not_flagged(tmp_path: Path) -> None:
    root = _app(tmp_path, {"api/exports.py": """
        export_limiter = RateLimiter(max_attempts=5, window_seconds=60)
        global_limiter = RateLimiter(max_attempts=5, window_seconds=60)

        async def dep(ctx):
            export_limiter.check(f"export:{ctx.user_id}")
            global_limiter.check("every-client")
    """})
    assert plain_limiters_on_a_network_key(root) == set()


def test_a_client_network_limiter_is_never_flagged_and_is_listed(tmp_path: Path) -> None:
    root = _app(tmp_path, {"core/rate_limit/__init__.py": """
        login_limiter = ClientNetworkLimiter(max_attempts=5, window_seconds=60)
        other_limiter: ClientNetworkLimiter = ClientNetworkLimiter(max_attempts=5, window_seconds=60)
        plain_limiter = RateLimiter(max_attempts=5, window_seconds=60)

        def check(request):
            login_limiter.check(request)
    """})
    assert plain_limiters_on_a_network_key(root) == set()
    assert client_network_limiters(root) == {
        ("app.core.rate_limit", "login_limiter"),
        ("app.core.rate_limit", "other_limiter"),
    }


def test_limiters_built_inside_a_function_are_not_module_level(tmp_path: Path) -> None:
    root = _app(tmp_path, {"api/router.py": """
        def build():
            limiter = RateLimiter(max_attempts=5, window_seconds=60)
            return limiter
    """})
    assert plain_limiters_on_a_network_key(root) == set()
    assert client_network_limiters(root) == set()
