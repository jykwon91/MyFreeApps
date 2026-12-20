"""What the device-lock tests share: a private lock directory, registry and fake simctl, and the processes
a test starts."""
import json
import os
import shlex
import subprocess
import sys
import time
from collections.abc import Callable
from pathlib import Path
from typing import Optional

AGENT = Path(__file__).resolve().parents[1] / "agent"
SCRIPT = AGENT / "device-lock.py"
FAKE_SIMCTL = Path(__file__).resolve().with_name("fake_simctl.py")
BEFORE_POOLS = Path(__file__).resolve().with_name("device_lock_before_pools.py")
sys.path.insert(0, str(AGENT))

from device_pool import FIRST  # noqa: E402

ERROR = 2
TIMED_OUT = 3
DEVICE_TYPE = "com.apple.CoreSimulator.SimDeviceType.iPhone-17"
RUNTIME = "com.apple.CoreSimulator.SimRuntime.iOS-27-2"


def wait_until(condition: Callable[[], bool], what: str) -> None:
    deadline = time.monotonic() + 20
    while not condition():
        assert time.monotonic() < deadline, f"never happened: {what}"
        time.sleep(0.05)


def finished(process: "subprocess.Popen[str]") -> "tuple[int, str, str]":
    out, err = process.communicate(timeout=30)
    return process.returncode, out, err


class Bench:
    """A private lock directory, registry and simulator set, and every process the test starts. The first
    simulator is installed and booted, as on the owner's Mac; memory pressure reads normal."""

    def __init__(self, tmp_path: Path) -> None:
        self.dir = tmp_path / "lock"
        self.registry = tmp_path / "registry.md"
        self.simulators = tmp_path / "simulators.json"
        first = FIRST["ios"]
        self.simulators.write_text(json.dumps({"devices": {first.id: {
            "name": first.name, "state": "Booted", "type": DEVICE_TYPE, "runtime": RUNTIME}}, "calls": []}))
        self.env = {**os.environ, "DEVICE_LOCK_DIR": str(self.dir), "BG_REGISTRY": str(self.registry),
                    "DEVICE_LOCK_SIMCTL": shlex.join([sys.executable, str(FAKE_SIMCTL)]), "FAKE_SIMCTL_STATE": str(self.simulators),
                    "DEVICE_LOCK_MEMORY_PRESSURE": "1", "ANDROID_AVD_HOME": str(tmp_path / "avd")}
        self.processes: list[subprocess.Popen[str]] = []
        # The pre-pool copy finds bg-registry.py and process_identity.py beside itself, as in an old worktree.
        old = tmp_path / "old"
        old.mkdir()
        self.old_script = old / "device-lock.py"
        self.old_script.write_text(BEFORE_POOLS.read_text())
        for helper in ("bg-registry.py", "file_lock.py", "process_identity.py"):
            (old / helper).symlink_to(AGENT / helper)

    def spawn(self, command: list[str]) -> "subprocess.Popen[str]":
        process = subprocess.Popen(command, env=self.env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        self.processes.append(process)
        return process

    def stop_all(self) -> None:
        for process in self.processes:
            if process.poll() is None:
                process.kill()
            process.communicate()

    def owner(self) -> "subprocess.Popen[str]":
        return self.spawn([sys.executable, "-c", "import time; time.sleep(120)"])

    def claim_command(self, device: str, name: str, owner: int, *args: str, script: Path = SCRIPT) -> list[str]:
        return [sys.executable, str(script), "claim", device, name, "--session", "s1", "--why", "check",
                "--pid", str(owner), "--poll-sec", "0.1", *args]

    def claim(self, device: str, name: str, owner: Optional[int] = None, *args: str,
              script: Path = SCRIPT) -> "subprocess.CompletedProcess[str]":
        command = self.claim_command(device, name, owner or os.getpid(), *args, script=script)
        return subprocess.run(command, env=self.env, capture_output=True, text=True, timeout=30)

    def queue(self, device: str, name: str, owner: Optional[int] = None) -> "subprocess.Popen[str]":
        process = self.spawn(self.claim_command(device, name, owner or os.getpid()))
        wait_until(lambda: name in self.waiting(device), f"{name} queued for {device}")
        return process

    def run(self, *args: str, script: Path = SCRIPT) -> "subprocess.CompletedProcess[str]":
        return subprocess.run([sys.executable, str(script), *args], env=self.env, capture_output=True, text=True, timeout=30)

    def claims(self, device: str) -> list[dict]:
        slot = self.state().get(device, {})
        extras = [entry["claim"] for entry in self.extras().get(device, [])]
        return [entry for entry in [slot.get("holder"), *extras, *slot.get("queue", [])] if entry]

    def token(self, device: str, name: str) -> str:
        return next(entry["token"] for entry in self.claims(device) if entry["name"] == name)

    def release(self, device: str, name: str) -> "subprocess.CompletedProcess[str]":
        return self.run("release", device, name, "--token", self.token(device, name))

    def state(self) -> dict:
        path = self.dir / "state.json"
        return json.loads(path.read_text()) if path.exists() else {}

    def extras(self) -> dict:
        path = self.dir / "extras.json"
        return json.loads(path.read_text()) if path.exists() else {}

    def holder(self, device: str) -> Optional[str]:
        entry = self.state().get(device, {}).get("holder")
        return entry["name"] if entry else None

    def holders(self, device: str) -> dict[str, str]:
        """Device name -> holder name, for every held device of the kind."""
        held = {entry["device"]["name"]: entry["claim"]["name"] for entry in self.extras().get(device, [])}
        if self.holder(device):
            held[FIRST[device].name] = self.holder(device)
        return held

    def waiting(self, device: str) -> list[str]:
        return [entry["name"] for entry in self.state().get(device, {}).get("queue", [])]

    def active_rows(self) -> list[str]:
        if not self.registry.exists():
            return []
        return [line for line in self.registry.read_text().splitlines() if line.startswith("## ACTIVE:")]

    def simulator_states(self) -> dict[str, str]:
        devices = json.loads(self.simulators.read_text())["devices"]
        return {device["name"]: device["state"] for device in devices.values()}

    def simctl_calls(self) -> list[list[str]]:
        return json.loads(self.simulators.read_text())["calls"]
