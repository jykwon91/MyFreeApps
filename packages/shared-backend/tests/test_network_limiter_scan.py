"""The limiter scanner reads module-level limiters and the plain ones charged on a client network."""
from __future__ import annotations

import textwrap
from pathlib import Path

import pytest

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


_PRE_PR_MGA = """
    from platform_shared.core.client_network import client_network_key
    from app.core.rate_limit import RateLimiter, check_with_retry_after

    vote_limiter = RateLimiter(max_attempts=60, window_seconds=3600)
    submit_hourly_limiter = RateLimiter(max_attempts=5, window_seconds=3600)
    submit_daily_limiter = RateLimiter(max_attempts=20, window_seconds=86400)

    async def check_submit_ip_limits(request):
        network = client_network_key(request)
        check_with_retry_after(submit_hourly_limiter, f"wow-feature-submit-hour:{network}")
        check_with_retry_after(submit_daily_limiter, f"wow-feature-submit-day:{network}")

    async def check_vote_ip_limit(request):
        check_with_retry_after(vote_limiter, f"wow-feature-vote:{client_network_key(request)}")
"""


def test_the_pre_fix_mga_pattern_is_flagged(tmp_path: Path) -> None:
    """``check_with_retry_after(limiter, f"...{client_network_key(request)}")`` was how MGA charged 13 of its limiters."""
    root = _app(tmp_path, {"api/wow_features.py": _PRE_PR_MGA})
    assert plain_limiters_on_a_network_key(root) == {
        ("app.api.wow_features", "vote_limiter"),
        ("app.api.wow_features", "submit_hourly_limiter"),
        ("app.api.wow_features", "submit_daily_limiter"),
    }


@pytest.mark.parametrize(
    "source",
    [
        pytest.param(
            """
            limiter = RateLimiter(5, 60)
            def check_with_retry_after(lim, key): lim.check(key)
            async def dep(request):
                check_with_retry_after(limiter, f"x:{client_network_key(request)}")
            """,
            id="a-wrapper-function-takes-the-limiter",
        ),
        pytest.param(
            """
            limiter = RateLimiter(5, 60)
            async def dep(request):
                check_user_rate_limit(client_network_key(request), limiter)
            """,
            id="the-limiter-comes-after-the-key",
        ),
        pytest.param(
            """
            limiter = RateLimiter(5, 60)
            def _key(request):
                return f"x:{client_network_key(request)}"
            async def dep(request):
                limiter.check(_key(request))
            """,
            id="a-helper-builds-the-key",
        ),
        pytest.param(
            """
            limiter = RateLimiter(5, 60)
            def _inner(request):
                return client_wide_network_key(request)
            def _key(request):
                return "x:" + _inner(request)
            async def dep(request):
                limiter.check(_key(request))
            """,
            id="a-helper-of-a-helper-builds-the-key",
        ),
        pytest.param(
            """
            from platform_shared.core.client_network import client_network_key as net
            limiter = RateLimiter(5, 60)
            async def dep(request):
                limiter.check(net(request))
            """,
            id="the-key-function-is-imported-under-another-name",
        ),
        pytest.param(
            """
            limiter = RateLimiter(5, 60)
            async def dep(request):
                key = "x:"
                key += client_network_key(request)
                limiter.check(key)
            """,
            id="the-key-is-built-with-augmented-assignment",
        ),
        pytest.param(
            """
            from platform_shared.core.rate_limit import RateLimiter as RL
            limiter = RL(5, 60)
            async def dep(request):
                limiter.check(client_network_key(request))
            """,
            id="the-class-is-imported-under-another-name",
        ),
        pytest.param(
            """
            LIMITS = {"a": RateLimiter(5, 60), "b": RateLimiter(5, 60)}
            async def dep(request):
                LIMITS["a"].check(client_network_key(request))
            """,
            id="the-limiter-sits-in-a-dict",
        ),
        pytest.param(
            """
            limiter = RateLimiter(5, 60)
            async def dep(request):
                limiter.try_acquire(key=client_network_key(request))
            """,
            id="the-key-is-a-keyword-argument",
        ),
    ],
)
def test_every_way_of_charging_a_plain_limiter_on_a_network_key_is_flagged(tmp_path: Path, source: str) -> None:
    root = _app(tmp_path, {"api/m.py": source})
    assert len(plain_limiters_on_a_network_key(root)) == 1


def test_limiters_are_followed_across_modules_and_aliases(tmp_path: Path) -> None:
    root = _app(tmp_path, {
        "core/rate_limit.py": "export_limiter = RateLimiter(5, 60)\nother_limiter = RateLimiter(5, 60)\n",
        "api/by_name.py": """
            from app.core.rate_limit import export_limiter as shared

            async def dep(request):
                shared.check(client_network_key(request))
        """,
        "api/by_module.py": """
            from app.core import rate_limit

            async def dep(ctx):
                rate_limit.other_limiter.check(str(ctx.user_id))
        """,
    })
    assert plain_limiters_on_a_network_key(root) == {("app.core.rate_limit", "export_limiter")}


def test_a_re_exported_limiter_is_attributed_to_where_it_is_defined(tmp_path: Path) -> None:
    root = _app(tmp_path, {
        "core/rate_limit.py": "limiter = RateLimiter(5, 60)\n",
        "core/__init__.py": "from app.core.rate_limit import limiter\n",
        "api/m.py": """
            from app.core import limiter

            async def dep(request):
                limiter.check(client_network_key(request))
        """,
    })
    assert plain_limiters_on_a_network_key(root) == {("app.core.rate_limit", "limiter")}


def test_the_same_name_in_two_modules_is_told_apart(tmp_path: Path) -> None:
    root = _app(tmp_path, {
        "api/a.py": "_webhook_limiter = RateLimiter(5, 60)\nasync def d(request):\n    _webhook_limiter.check(client_network_key(request))\n",
        "api/b.py": "_webhook_limiter = RateLimiter(5, 60)\nasync def d(ctx):\n    _webhook_limiter.check(str(ctx.user_id))\n",
    })
    assert plain_limiters_on_a_network_key(root) == {("app.api.a", "_webhook_limiter")}


def test_a_variable_that_is_a_user_key_in_another_function_is_not_flagged(tmp_path: Path) -> None:
    root = _app(tmp_path, {"api/m.py": """
        limiter = RateLimiter(5, 60)

        async def by_network(request):
            key = client_network_key(request)
            return key

        async def by_user(ctx):
            key = str(ctx.user_id)
            limiter.check(key)
    """})
    assert plain_limiters_on_a_network_key(root) == set()
