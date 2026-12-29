"""The conformance reader that tells whether an app's suite runs the anonymous-route walk."""
from __future__ import annotations

import pytest

from tests.anonymous_route_walk_checks import runs_the_anonymous_route_probe, runs_the_anonymous_route_walk

_IMPORT = "from platform_shared.testing.anonymous_routes import anonymous_route_problems\n"


def test_a_test_asserting_no_problems_counts() -> None:
    source = _IMPORT + "def test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n"
    assert runs_the_anonymous_route_walk(source)


def test_an_unrelated_name_called_skip_does_not_refuse() -> None:
    source = _IMPORT + "def skip(x):\n    return x\ndef test_walk():\n    skip(1)\n    assert anonymous_route_problems(app, exempt={}) == []\n"
    assert runs_the_anonymous_route_walk(source)


def test_other_marks_do_not_stop_it_counting() -> None:
    source = _IMPORT + "import pytest\n@pytest.mark.asyncio\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n"
    assert runs_the_anonymous_route_walk(source)


@pytest.mark.parametrize(
    "source",
    [
        pytest.param("def test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="not-imported"),
        pytest.param(_IMPORT + "def helper():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="not-a-test"),
        pytest.param(_IMPORT + "def test_walk():\n    anonymous_route_problems(app, exempt={})\n", id="result-unchecked"),
        pytest.param(_IMPORT + "def test_walk():\n    assert anonymous_route_problems(app, exempt={}) != ['x']\n", id="wrong-check"),
        pytest.param(_IMPORT + "import pytest\n@pytest.mark.skip(reason='x')\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="skipped"),
        pytest.param(_IMPORT + "import pytest\n@pytest.mark.skipif(True, reason='x')\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="skipif"),
        pytest.param(_IMPORT + "import pytest\n@pytest.mark.xfail\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="xfail"),
        pytest.param(_IMPORT + "import pytest\npytestmark = pytest.mark.skip(reason='x')\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="module-mark"),
        pytest.param(_IMPORT + "import pytest\ndef test_walk():\n    pytest.skip('x')\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="skip-call"),
        pytest.param(_IMPORT + "from pytest import mark\n@mark.skip(reason='x')\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="from-import-mark"),
        pytest.param(_IMPORT + "from pytest import mark as m\n@m.skipif(True, reason='x')\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="aliased-mark"),
        pytest.param(_IMPORT + "from pytest import skip\ndef test_walk():\n    skip('x')\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="from-import-skip"),
        pytest.param(_IMPORT + "import pytest as pt\n@pt.mark.skip\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="aliased-pytest"),
        pytest.param(_IMPORT + "import pytest\ndef test_walk():\n    pytest.importorskip('app')\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="importorskip-in-test"),
        pytest.param(_IMPORT + "import pytest\npytest.importorskip('app')\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="importorskip-module"),
        pytest.param(_IMPORT + "import pytest\npytestmark: list = [pytest.mark.skip]\ndef test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="annotated-pytestmark"),
        pytest.param(
            "from platform_shared.testing.anonymous_routes import anonymous_route_problems as walk\n"
            "def test_walk():\n    assert walk(app, exempt={}) == []\n",
            id="renamed",
        ),
    ],
)
def test_anything_else_does_not(source: str) -> None:
    assert not runs_the_anonymous_route_walk(source)


_PROBE_IMPORT = "from platform_shared.testing.anonymous_route_probe import anonymous_route_probe_problems\n"
_PROBE_CALL = "assert await anonymous_route_probe_problems(app, exempt={}, not_probed={}) == []\n"


def test_an_async_test_asserting_the_awaited_probe_finds_nothing_counts() -> None:
    assert runs_the_anonymous_route_probe(_PROBE_IMPORT + "async def test_probe():\n    " + _PROBE_CALL)


@pytest.mark.parametrize(
    "source",
    [
        pytest.param("async def test_probe():\n    " + _PROBE_CALL, id="not-imported"),
        pytest.param(_PROBE_IMPORT + "def test_probe():\n    assert anonymous_route_probe_problems(app, exempt={}, not_probed={}) == []\n", id="not-awaited"),
        pytest.param(_PROBE_IMPORT + "async def helper():\n    " + _PROBE_CALL, id="not-a-test"),
        pytest.param(_PROBE_IMPORT + "async def test_probe():\n    await anonymous_route_probe_problems(app, exempt={}, not_probed={})\n", id="result-unchecked"),
        pytest.param(_PROBE_IMPORT + "async def test_probe():\n    assert await anonymous_route_probe_problems(app, exempt={}, not_probed={}) != ['x']\n", id="wrong-check"),
        pytest.param(_PROBE_IMPORT + "import pytest\n@pytest.mark.skip\nasync def test_probe():\n    " + _PROBE_CALL, id="skipped"),
        pytest.param(_PROBE_IMPORT + "import pytest\npytestmark = pytest.mark.xfail\nasync def test_probe():\n    " + _PROBE_CALL, id="module-mark"),
        pytest.param(_PROBE_IMPORT + "import pytest\nasync def test_probe():\n    pytest.skip('x')\n    " + _PROBE_CALL, id="skip-call"),
        pytest.param(_IMPORT + "def test_walk():\n    assert anonymous_route_problems(app, exempt={}) == []\n", id="the-walk-is-not-the-probe"),
    ],
)
def test_anything_else_is_not_the_probe_running(source: str) -> None:
    assert not runs_the_anonymous_route_probe(source)


def test_the_probe_is_not_the_walk() -> None:
    assert not runs_the_anonymous_route_walk(_PROBE_IMPORT + "async def test_probe():\n    " + _PROBE_CALL)
