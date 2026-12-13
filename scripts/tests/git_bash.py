"""The bash that runs the repo's shell scripts."""
import subprocess
import sys
from pathlib import Path


def bash_path() -> str:
    """Git's own bash on Windows, where a "bash" found on PATH is often WSL's."""
    if sys.platform != "win32":
        return "bash"
    # <Git>/mingw64/libexec/git-core
    exec_path = subprocess.run(["git", "--exec-path"], check=True, capture_output=True, text=True).stdout.strip()
    return str(Path(exec_path).parents[2] / "bin" / "bash.exe")
