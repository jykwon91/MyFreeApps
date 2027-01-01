"""The pricing module prices only 5-minute cache writes, so no 1-hour cache TTL may be requested.

A 1-hour write bills at 2x input; requesting one would silently undercount ``cost_usd``.
Add the 1-hour rate to ``claude_pricing_constants`` and ``claude_cost_usd`` before lifting this.
"""
import re
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app"
_TTL_KEY = re.compile(r"""["']ttl["']\s*:|\bttl\s*=""")


def test_no_cache_control_requests_a_ttl() -> None:
    offenders = [
        str(path.relative_to(APP))
        for path in APP.rglob("*.py")
        if "cache_control" in (text := path.read_text()) and _TTL_KEY.search(text)
    ]
    assert offenders == []


def test_the_guard_sees_a_ttl_when_one_is_added() -> None:
    assert _TTL_KEY.search('"cache_control": {"type": "ephemeral", "ttl": "1h"}')
