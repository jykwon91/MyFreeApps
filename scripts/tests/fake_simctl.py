"""Stands in for `xcrun simctl` in the device-lock tests: the simulators live in the JSON file named by
FAKE_SIMCTL_STATE, and every call is recorded there."""
import fcntl
import json
import os
import sys
import uuid
from pathlib import Path

STATE = Path(os.environ["FAKE_SIMCTL_STATE"])


def main(args: list[str]) -> int:
    with open(f"{STATE}.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        state = json.loads(STATE.read_text())
        state["calls"].append(args)
        code = run(state["devices"], args)
        STATE.write_text(json.dumps(state))
        return code


def run(devices: dict, args: list[str]) -> int:
    command, rest = args[0], args[1:]
    if command == "list" and os.environ.get("FAKE_SIMCTL_LIST_FAILS"):
        print("CoreSimulatorService connection interrupted", file=sys.stderr)
        return 1
    if command == "list":
        by_runtime: dict[str, list] = {}
        for udid, device in devices.items():
            by_runtime.setdefault(device["runtime"], []).append(
                {"udid": udid, "name": device["name"], "state": device["state"], "deviceTypeIdentifier": device["type"]})
        print(json.dumps({"devices": by_runtime}))
        return 0
    if command == "create":
        name, device_type, runtime = rest
        udid = str(uuid.uuid4()).upper()
        devices[udid] = {"name": name, "state": "Shutdown", "type": device_type, "runtime": runtime}
        print(udid)
        return 0
    device = devices.get(rest[0])
    if device is None:
        print(f"Invalid device: {rest[0]}", file=sys.stderr)
        return 164
    if command == "boot":
        if device["state"] == "Booted":
            print("Unable to boot device in current state: Booted", file=sys.stderr)
            return 149
        device["state"] = "Booted"
    elif command == "shutdown":
        device["state"] = "Shutdown"
    elif command == "bootstatus":
        if device["state"] != "Booted":
            print("bootstatus without -b on a device that is not booting would wait forever", file=sys.stderr)
            return 3
    else:
        print(f"unknown subcommand {command}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
