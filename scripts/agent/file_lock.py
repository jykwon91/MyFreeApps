"""An exclusive lock on a file, held for a `with` block, on macOS, Linux and Windows.

Waits as long as it takes, and the system drops it if the holder dies.
"""
import contextlib
import sys
from collections.abc import Iterator
from pathlib import Path

if sys.platform == "win32":
    import errno
    import msvcrt

    def _lock(fd: int) -> None:
        # LK_LOCK gives up with EDEADLOCK after about ten seconds; keep waiting, as flock does.
        while True:
            try:
                msvcrt.locking(fd, msvcrt.LK_LOCK, 1)
                return
            except OSError as error:
                if error.errno != errno.EDEADLOCK:
                    raise

    def _unlock(fd: int) -> None:
        msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)

else:
    import fcntl

    def _lock(fd: int) -> None:
        fcntl.flock(fd, fcntl.LOCK_EX)

    def _unlock(fd: int) -> None:
        fcntl.flock(fd, fcntl.LOCK_UN)


@contextlib.contextmanager
def locked(path: Path) -> Iterator[None]:
    # The file stays empty; Windows locks its first byte, which needn't exist.
    with open(path, "a") as handle:
        handle.seek(0)
        _lock(handle.fileno())
        try:
            yield
        finally:
            _unlock(handle.fileno())
