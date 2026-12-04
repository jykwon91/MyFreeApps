"""Which processes are alive. A process is identified by PID and start time, so a reused PID isn't
mistaken for the one that was recorded. Nothing here sends a process anything."""
import os
import subprocess
from collections.abc import Callable
from typing import Optional


class ProbeError(RuntimeError):
    """ps couldn't describe a process that exists."""


def _ps(pid: int, fields: str) -> subprocess.CompletedProcess[str]:
    # The start time is compared as text, so its format must not depend on the caller's locale or zone.
    env = {**os.environ, "LC_ALL": "C", "TZ": "UTC0"}
    return subprocess.run(["ps", "-o", fields, "-p", str(pid)], env=env, capture_output=True, text=True)


def _exists(pid: int) -> bool:
    try:
        os.kill(pid, 0)  # signal 0 only asks whether the PID exists
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def start_time(pid: int) -> Optional[str]:
    """When the process started, or None if it has exited (a zombie has)."""
    result = _ps(pid, "stat=,lstart=")
    parts = result.stdout.split(None, 1)
    if result.returncode == 0 and len(parts) == 2:
        return None if parts[0].startswith("Z") else parts[1].strip()
    if not _exists(pid):
        return None
    raise ProbeError(f"ps could not describe live pid {pid}: {result.stderr.strip()}")


def parent_and_command(pid: int) -> tuple[int, str]:
    result = _ps(pid, "ppid=,comm=")
    parts = result.stdout.split(None, 1)
    if result.returncode != 0 or len(parts) != 2:
        raise ProbeError(f"ps could not describe pid {pid}: {result.stderr.strip()}")
    return int(parts[0]), parts[1].strip()


def find_ancestor(name: str, pid: int, lookup: Callable[[int], tuple[int, str]] = parent_and_command) -> Optional[int]:
    """The nearest process at or above `pid` whose executable is called `name`."""
    while pid > 1:
        parent, command = lookup(pid)
        if os.path.basename(command) == name:
            return pid
        pid = parent
    return None
