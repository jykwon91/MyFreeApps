"""platform_shared.workers.heartbeat."""
from __future__ import annotations

import os
import time
from pathlib import Path

from platform_shared.workers.heartbeat import clear_heartbeat, touch_heartbeat


def test_touch_creates_the_file_and_clear_removes_it(tmp_path: Path) -> None:
    path = tmp_path / "hb"
    assert not path.exists()
    touch_heartbeat(path)
    assert path.exists()
    clear_heartbeat(path)
    assert not path.exists()
    clear_heartbeat(path)  # idempotent


def test_touch_advances_the_mtime(tmp_path: Path) -> None:
    path = tmp_path / "hb"
    touch_heartbeat(path)
    os.utime(path, (time.time() - 100, time.time() - 100))
    touch_heartbeat(path)
    assert time.time() - path.stat().st_mtime < 5
