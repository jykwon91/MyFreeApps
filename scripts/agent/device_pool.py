"""The devices device-lock.py hands out: which ones exist per kind, and starting iOS simulators on demand.

The pool is in <lock dir>/pool.json, written by `device-lock.py setup`. Without it each kind has only its
first device, the one phone-env.sh names and copies of device-lock.py from before pools hand out. Simulators
are addressed by exact UDID; this module boots and shuts down only devices of the pool, and only when the
lock says nobody holds them.
"""
import dataclasses
import json
import os
import shlex
import subprocess
import sys
from pathlib import Path
from typing import Optional

KINDS = {"android": "emulator", "ios": "simulator"}


@dataclasses.dataclass(frozen=True)
class Device:
    name: str
    id: str  # iOS: the simulator's UDID. Android: the AVD name.


# Keep in step with phone-env.sh: older copies of device-lock.py hand out only these.
FIRST = {
    "android": Device("mfa_pixel", "mfa_pixel"),
    "ios": Device("mfa_iphone", "7D69B85D-1605-4CB9-A315-E4FAF600E7AC"),
}
# Measured 2026-12-20 on the 32 GB M5: one booted simulator takes about 12.7 GB of footprint and one
# emulator about 5.9 GB, and with one of each running the kernel already reported memory pressure WARN
# (5.7 GB swapped). So two simulators at most, a second one booted only while pressure is normal, and
# one emulator.
DEFAULT_SIZE = {"android": 1, "ios": 2}
ANDROID_FIRST_PORT = 5554
SIMCTL_TIMEOUT_SEC = 60
BOOT_TIMEOUT_SEC = 600
SYSCTL_TIMEOUT_SEC = 5
NORMAL_PRESSURE = "1"  # kern.memorystatus_vm_pressure_level: 1 normal, 2 warn, 4 critical


class PoolError(RuntimeError):
    pass


def default_pool() -> dict[str, list[Device]]:
    return {kind: [device] for kind, device in FIRST.items()}


def load_pool(path: Path) -> dict[str, list[Device]]:
    pool = default_pool()
    if not path.exists():
        return pool
    try:
        raw = json.loads(path.read_text())
        for kind in KINDS:
            if kind in raw:
                pool[kind] = [Device(entry["name"], entry["id"]) for entry in raw[kind]]
    except (ValueError, TypeError, KeyError) as error:
        raise PoolError(f"unreadable pool file {path}: {error}") from error
    for kind, devices in pool.items():
        if not devices or devices[0] != FIRST[kind]:
            raise PoolError(f"{path}: the first {kind} device must be {FIRST[kind]}, which older copies of "
                            "device-lock.py hand out")
        if len({device.id for device in devices}) != len(devices) or len({d.name for d in devices}) != len(devices):
            raise PoolError(f"{path}: {kind} devices must have distinct names and ids")
    return pool


def save_pool(path: Path, pool: dict[str, list[Device]]) -> None:
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({kind: [dataclasses.asdict(d) for d in devices] for kind, devices in pool.items()},
                                    indent=2))
    os.replace(temporary, path)


def android_port(pool: list[Device], device: Device) -> int:
    return ANDROID_FIRST_PORT + 2 * pool.index(device)


def how_to_use(kind: str, pool: list[Device], device: Device) -> str:
    if kind == "ios":
        return (f"use simulator {device.name} (UDID {device.id}), booted; pass that UDID to every simctl/expo "
                f"command:\n  export IOS_SIMULATOR={device.id}")
    port = android_port(pool, device) if device in pool else ANDROID_FIRST_PORT
    return (f"use emulator {device.name}; if it isn't running, start it with -avd {device.name} -port {port}:\n"
            f"  export ANDROID_AVD={device.name} ANDROID_SERIAL=emulator-{port}")


def simctl(*args: str, timeout: float = SIMCTL_TIMEOUT_SEC) -> str:
    # DEVICE_LOCK_SIMCTL replaces `xcrun simctl` (tests).
    command = [*shlex.split(os.environ.get("DEVICE_LOCK_SIMCTL") or "xcrun simctl"), *args]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired as error:
        raise PoolError(f"simctl {' '.join(args)} did not finish in {timeout:g}s") from error
    if result.returncode != 0:
        raise PoolError(f"simctl {' '.join(args)} failed: {result.stderr.strip() or result.stdout.strip()}")
    return result.stdout


@dataclasses.dataclass(frozen=True)
class Simulator:
    name: str
    state: str
    device_type: str
    runtime: str


def simulators() -> dict[str, Simulator]:
    """Every installed simulator, by UDID."""
    output = simctl("list", "devices", "-j")
    try:
        listing = json.loads(output)
        return {entry["udid"]: Simulator(entry["name"], entry["state"], entry["deviceTypeIdentifier"], runtime)
                for runtime, entries in listing["devices"].items() for entry in entries}
    except (ValueError, KeyError, TypeError, AttributeError) as error:
        raise PoolError(f"unexpected simctl list output: {error}") from error


def memory_pressure_normal() -> bool:
    # DEVICE_LOCK_MEMORY_PRESSURE replaces the kernel's reading (tests).
    level = os.environ.get("DEVICE_LOCK_MEMORY_PRESSURE")
    if level is None:
        # Runs inside the lock with stop signals held back, so it is bounded; no reading means don't boot.
        try:
            result = subprocess.run(["sysctl", "-n", "kern.memorystatus_vm_pressure_level"], capture_output=True,
                                    text=True, timeout=SYSCTL_TIMEOUT_SEC)
        except (OSError, subprocess.TimeoutExpired):
            return False
        level = result.stdout.strip() if result.returncode == 0 else ""
    return level == NORMAL_PRESSURE


def boot(device: Device) -> None:
    """Start a simulator the caller holds, if it is shut down, and wait until it is usable."""
    found = simulators().get(device.id)
    if found is None:
        raise PoolError(f"simulator {device.name} ({device.id}) is not installed: run device-lock.py setup ios")
    if found.state != "Booted":
        print(f"booting {device.name}", flush=True)
        simctl("boot", device.id)
    simctl("bootstatus", device.id, timeout=BOOT_TIMEOUT_SEC)


def shut_down(devices: list[Device]) -> None:
    """Shut down those of these simulators that are running. The caller makes sure nobody holds them."""
    running = booted_ids()
    for device in devices:
        if device.id in running:
            simctl("shutdown", device.id)


def booted_ids() -> set[str]:
    return {udid for udid, found in simulators().items() if found.state == "Booted"}


def extra_names(kind: str, size: int) -> list[str]:
    return [f"{FIRST[kind].name}_{number}" for number in range(2, size + 1)]


def ios_pool(size: int) -> list[Device]:
    """The first simulator plus mfa_iphone_2.. up to size, creating the missing ones like the first."""
    installed = simulators()
    first = installed.get(FIRST["ios"].id)
    if first is None:
        raise PoolError(f"the first simulator {FIRST['ios']} is not installed")
    devices = [FIRST["ios"]]
    for name in extra_names("ios", size):
        matches = [udid for udid, found in installed.items() if found.name == name]
        if len(matches) > 1:
            raise PoolError(f"{len(matches)} simulators are named {name}; rename or delete all but one")
        udid = matches[0] if matches else simctl("create", name, first.device_type, first.runtime).strip()
        devices.append(Device(name, udid))
    return devices


def android_pool(size: int) -> list[Device]:
    """mfa_pixel plus mfa_pixel_2.. up to size; those AVDs must already exist."""
    avd_home = Path(os.environ.get("ANDROID_AVD_HOME") or Path.home() / ".android" / "avd")
    missing = [name for name in extra_names("android", size) if not (avd_home / f"{name}.ini").exists()]
    if missing:
        raise PoolError(f"no AVD named {', '.join(missing)} in {avd_home}: create each with avdmanager create avd "
                        f"-n <name>, using the same system image as {FIRST['android'].name}, then run setup again")
    return [FIRST["android"], *(Device(name, name) for name in extra_names("android", size))]


def build_pool(kind: str, size: int) -> list[Device]:
    if size < 1:
        raise PoolError("--size must be at least 1")
    return ios_pool(size) if kind == "ios" else android_pool(size)


def first_free(kind: str, pool: list[Device], taken: set[str]) -> Optional[Device]:
    """The device to hand out next. The first device whenever it is free, as before pools; after it, a
    running simulator; a shut-down one only while memory pressure is normal, since booting costs gigabytes."""
    free = [device for device in pool if device.id not in taken]
    if not free:
        return None
    if free[0] == pool[0] or kind != "ios":
        return free[0]
    try:
        running = booted_ids()
    except PoolError as error:
        # A waiter keeps its place through a simctl hiccup; the first device is still handed out above.
        print(f"warning: can't tell which simulators run, none handed out this round: {error}", file=sys.stderr)
        return None
    booted = [device for device in free if device.id in running]
    if booted:
        return booted[0]
    return free[0] if memory_pressure_normal() else None
