"""``python -m app.cli`` runs: ``app.cli`` is a package, so it needs ``__main__.py``."""
import subprocess
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[1]


def test_python_dash_m_app_cli_help_lists_the_commands() -> None:
    result = subprocess.run(
        [sys.executable, "-m", "app.cli", "--help"],
        cwd=_BACKEND,
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )

    assert result.returncode == 0, result.stderr
    for command in ("create-review-user", "seed-operator", "sweep-media"):
        assert command in result.stdout
