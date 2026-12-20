#!/usr/bin/env python3
"""The Mac's Android emulators and iOS simulators, one user per device, first come first served.

  device-lock.py claim <android|ios> "<name>" --session ID --why TEXT [--timeout-min 120] [--poll-sec 5] [--pid N]
  device-lock.py release <android|ios> "<name>" (--token T | --force)
  device-lock.py status [android|ios]
  device-lock.py setup <android|ios> [--size N]

Each kind has a pool of devices (device_pool.py; `setup` sizes it). claim waits for its turn, takes a free
device and prints which one to use: for iOS a simulator UDID, which it boots first if it is shut down; for
Android an AVD name and adb serial. It exits 0 holding that device, 3 on timeout, 1 if refused or withdrawn,
2 on an error (registry, state file, ps, simctl). It prints a token; release needs it, because names are
shared by every session. --force releases a claim whose user is gone. The hold lasts until release, or until
the owner process exits: --pid, by default the `claude` process this runs under. A queued claim also leaves
the queue when its own process exits. Dead processes are found by exact PID and start time, and nothing is
ever killed. Extra simulators nobody holds or waits for are shut down; the first one is left running.

One name holds or waits for one device at a time. A user who needs both kinds uses them one after the
other: holding one while waiting for the other under a second name can deadlock until a timeout.
Waits and holds are written to the background process registry (bg-registry.py); don't add rows by hand.

state.json keeps the format copies of this script from before pools read and rewrite (old worktrees still
run them): the holder of each kind's first device and the queue. Holders of the other devices are in
extras.json, which those copies never touch, so they cannot drop them. DEVICE_LOCK_DIR overrides
~/.claude/device-lock (tests).
"""
import argparse
import contextlib
import dataclasses
import fcntl
import json
import os
import shlex
import signal
import subprocess
import sys
import time
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Optional

from device_pool import (
    DEFAULT_SIZE,
    FIRST,
    KINDS,
    Device,
    PoolError,
    boot,
    build_pool,
    first_free,
    how_to_use,
    load_pool,
    save_pool,
    shut_down,
)
from process_identity import ProbeError, find_ancestor, start_time

SCRIPT = Path(__file__).resolve()
REGISTRY = SCRIPT.with_name("bg-registry.py")
STOP_SIGNALS = (signal.SIGTERM, signal.SIGINT, signal.SIGHUP)
REFUSED = 1
ERROR = 2
TIMED_OUT = 3
MIN_POLL_SEC = 0.1
REGISTRY_TIMEOUT_SEC = 30


@dataclasses.dataclass
class Claim:
    token: str
    name: str
    session: str
    why: str
    owner_pid: int
    owner_started: str
    waiter_pid: int
    waiter_started: str
    since: float


@dataclasses.dataclass
class Hold:
    device: Device
    claim: Claim


@dataclasses.dataclass
class Slot:
    pool: list[Device]
    holder: Optional[Claim] = None  # holds the pool's first device
    queue: list[Claim] = dataclasses.field(default_factory=list)
    extras: dict[str, Hold] = dataclasses.field(default_factory=dict)  # every other device, by id

    def holds(self) -> list[Hold]:
        first = [Hold(self.pool[0], self.holder)] if self.holder else []
        return first + list(self.extras.values())


State = dict[str, Slot]


class Refused(Exception):
    pass


class TimedOut(Exception):
    pass


class Stopped(Exception):
    def __init__(self, signum: int) -> None:
        super().__init__(signum)
        self.signum = signum


def lock_dir() -> Path:
    return Path(os.environ.get("DEVICE_LOCK_DIR") or Path.home() / ".claude" / "device-lock")


def read_json(path: Path) -> dict:
    return json.loads(path.read_text()) if path.exists() else {}


def load(directory: Path) -> State:
    pool = load_pool(directory / "pool.json")
    raw = read_json(directory / "state.json")
    state = {}
    for kind in KINDS:
        slot = raw.get(kind, {})
        holder = slot.get("holder")
        state[kind] = Slot(pool[kind], Claim(**holder) if holder else None,
                           [Claim(**entry) for entry in slot.get("queue", [])])
    return state


def load_extras(directory: Path, state: State) -> None:
    raw = read_json(directory / "extras.json")
    for kind, slot in state.items():
        for entry in raw.get(kind, []):
            hold = Hold(Device(**entry["device"]), Claim(**entry["claim"]))
            slot.extras[hold.device.id] = hold


def load_or_explain(directory: Path) -> State:
    try:
        state = load(directory)
    except (ValueError, TypeError, AttributeError) as error:
        raise RuntimeError(f"unreadable state file {directory / 'state.json'}: {error}") from error
    try:
        load_extras(directory, state)
    except (ValueError, TypeError, AttributeError, KeyError) as error:
        raise RuntimeError(f"unreadable state file {directory / 'extras.json'}: {error}") from error
    return state


def write_json(path: Path, content: dict) -> None:
    # Written aside and renamed, so a process killed mid-write leaves the old state whole.
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(content, indent=2))
    os.replace(temporary, path)


def save(directory: Path, state: State) -> None:
    write_json(directory / "state.json", {kind: {"holder": dataclasses.asdict(slot.holder) if slot.holder else None,
                                                 "queue": [dataclasses.asdict(claim) for claim in slot.queue]}
                                          for kind, slot in state.items()})
    write_json(directory / "extras.json", {kind: [dataclasses.asdict(hold) for hold in slot.extras.values()]
                                           for kind, slot in state.items()})


def hold_title(kind: str, hold: Hold) -> str:
    # The first device's title is the one older copies close, so it doesn't name the device.
    where = "" if hold.device == FIRST[kind] else f" {hold.device.name}"
    return f"device-lock: {kind} {KINDS[kind]}{where} held by {hold.claim.name}"


def queue_title(kind: str, claim: Claim) -> str:
    # No "emulator"/"simulator" here: a waiter's row must not read as a device in use.
    return f"device-lock queue: {kind}, {claim.name}"


def registry(*args: str) -> subprocess.CompletedProcess[str]:
    # Stop signals are held back while this runs, so it must not be able to hang.
    seconds = float(os.environ.get("DEVICE_LOCK_REGISTRY_TIMEOUT_SEC") or REGISTRY_TIMEOUT_SEC)
    command = [sys.executable, str(REGISTRY), *args]
    try:
        return subprocess.run(command, capture_output=True, text=True, timeout=seconds)
    except subprocess.TimeoutExpired:
        return subprocess.CompletedProcess(command, 1, "", f"the registry did not answer in {seconds:g}s")


def open_row(title: str, claim: Claim, why: str, stop: str, deadline: str) -> None:
    result = registry("start", title, "--session", claim.session, "--why", why, "--stop", stop,
                      "--writes", f"{lock_dir()}/state.json, extras.json and these rows", "--deadline", deadline)
    if result.returncode != 0:
        raise RuntimeError(f"could not register '{title}': {result.stderr.strip()}")


def close_row(title: str, outcome: str) -> None:
    result = registry("stop", title, "--outcome", outcome)
    if result.returncode != 0:
        # The lock is the truth; a row someone already closed by hand must not wedge the device.
        print(f"warning: registry row not closed: {result.stderr.strip()}", file=sys.stderr)


def release_line(kind: str, name: str, proof: str) -> str:
    return f"python3 {shlex.quote(str(SCRIPT))} release {kind} '{name}' {proof}"


def grant(state: State, kind: str, claim: Claim, device: Device) -> None:
    hold = Hold(device, claim)
    stop = f"its user releases it with its token; if abandoned: {release_line(kind, claim.name, '--force')}"
    open_row(hold_title(kind, hold), claim, claim.why, stop, f"released by its user, or when pid {claim.owner_pid} exits")
    claim.since = time.time()  # from here on, how long it has held
    slot = state[kind]
    if device == slot.pool[0]:
        slot.holder = claim
    else:
        slot.extras[device.id] = hold


def drop(kind: str, slot: Slot, hold: Hold, outcome: str) -> None:
    close_row(hold_title(kind, hold), outcome)
    if hold.claim is slot.holder:
        slot.holder = None
    else:
        del slot.extras[hold.device.id]


def enqueue(state: State, kind: str, claim: Claim) -> None:
    stop = f"stop its background task, or kill {claim.waiter_pid} after ps -p {claim.waiter_pid} -o command= shows device-lock.py"
    open_row(queue_title(kind, claim), claim, f"waiting for {kind}: {claim.why}", stop, "ends when claimed or timed out")
    state[kind].queue.append(claim)


def dead_reason(claim: Claim, queued: bool) -> Optional[str]:
    if start_time(claim.owner_pid) != claim.owner_started:
        return f"owner pid {claim.owner_pid} is gone"
    if queued and start_time(claim.waiter_pid) != claim.waiter_started:
        return f"waiting pid {claim.waiter_pid} is gone"
    return None


def reap(state: State) -> None:
    """Drop holders whose owner exited, and waiters that exited or lost their owner."""
    for kind, slot in state.items():
        for hold in slot.holds():
            reason = dead_reason(hold.claim, queued=False)
            if reason:
                drop(kind, slot, hold, f"dropped: {reason}")
        for claim in list(slot.queue):
            reason = dead_reason(claim, queued=True)
            if reason:
                close_row(queue_title(kind, claim), f"dropped: {reason}")
                slot.queue.remove(claim)


def park(state: State) -> None:
    """Shut down the extra simulators nobody holds, when nobody waits for one: each costs gigabytes."""
    slot = state["ios"]
    idle = [device for device in slot.pool[1:] if device.id not in slot.extras]
    if slot.queue or not idle:
        return
    try:
        shut_down(idle)
    except PoolError as error:
        print(f"warning: idle simulators not shut down: {error}", file=sys.stderr)


@contextlib.contextmanager
def locked_state(changes: bool = True) -> Iterator[State]:
    """The state, with dead claims already dropped, held exclusively and saved on a clean exit."""
    directory = lock_dir()
    directory.mkdir(parents=True, exist_ok=True)
    # A stop signal waits until the state and the registry agree again.
    with open(directory / "lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        previous = signal.pthread_sigmask(signal.SIG_BLOCK, STOP_SIGNALS)
        try:
            state = load_or_explain(directory)
            reap(state)
            save(directory, state)
            yield state
            save(directory, state)
            if changes:
                park(state)
        finally:
            signal.pthread_sigmask(signal.SIG_SETMASK, previous)


def minutes_since(moment: float) -> str:
    return f"{int((time.time() - moment) // 60)}m"


def held_text(hold: Optional[Hold]) -> str:
    if not hold:
        return "free"
    held = hold.claim
    return (f'held by "{held.name}" (session {held.session}, owner pid {held.owner_pid}, '
            f"for {minutes_since(held.since)}): {held.why}")


def describe(kind: str, slot: Slot) -> str:
    holds = {hold.device.id: hold for hold in slot.holds()}
    devices = slot.pool + [hold.device for hold in slot.extras.values() if hold.device not in slot.pool]
    if len(devices) == 1:
        lines = [f"{kind}: {held_text(holds.get(devices[0].id))}"]
    else:
        lines = [f"{kind} {device.name}: {held_text(holds.get(device.id))}" for device in devices]
    for place, claim in enumerate(slot.queue, 1):
        lines.append(f'  waiting {place}. "{claim.name}" (session {claim.session}, {minutes_since(claim.since)}): {claim.why}')
    return "\n".join(lines)


def refuse_second_claim(state: State, name: str) -> None:
    for kind, slot in state.items():
        for claim in [hold.claim for hold in slot.holds()] + slot.queue:
            if claim.name == name:
                raise Refused(f'"{name}" is already in use for {kind} (session {claim.session}, owner pid '
                              f"{claim.owner_pid}). One name holds or waits for one device: pick a name unique to you, "
                              "or if that claim is yours, release it first with the token it printed")


def new_claim(args: argparse.Namespace) -> Claim:
    if args.poll_sec < MIN_POLL_SEC:
        raise Refused(f"--poll-sec must be at least {MIN_POLL_SEC}")
    for label, text in (("name", args.name), ("--session", args.session), ("--why", args.why)):
        if not text.strip() or len(text.splitlines()) != 1:
            raise Refused(f"{label} must be one non-empty line")
    if "'" in args.name:
        raise Refused("the name can't contain single quotes")
    owner = args.pid if args.pid is not None else find_ancestor("claude", os.getppid())
    if owner is None:
        raise Refused("no claude process above this one; pass --pid <the process whose exit should free the device>")
    owner_started = start_time(owner) if owner > 1 else None
    if owner_started is None:
        raise Refused(f"owner pid {owner} is not running")
    waiter_started = start_time(os.getpid())
    if waiter_started is None:
        raise ProbeError("ps does not show this process")
    return Claim(uuid.uuid4().hex[:12], args.name, args.session, args.why, owner, owner_started,
                 os.getpid(), waiter_started, time.time())


def free_device(kind: str, slot: Slot) -> Optional[Device]:
    return first_free(kind, slot.pool, {hold.device.id for hold in slot.holds()})


def try_take(state: State, kind: str, claim: Claim) -> Optional[Device]:
    """A queued claim's turn: it is first in line and a device is free."""
    slot = state[kind]
    if not any(queued.token == claim.token for queued in slot.queue):
        raise Refused(f'"{claim.name}" is no longer queued for {kind}: released, or its owner exited')
    if slot.queue[0].token != claim.token:
        return None
    device = free_device(kind, slot)
    if device is None:
        return None
    grant(state, kind, claim, device)
    close_row(queue_title(kind, claim), "claimed the device")
    slot.queue.pop(0)
    return device


def abandon(kind: str, claim: Claim, outcome: str) -> None:
    with locked_state() as state:
        slot = state[kind]
        for hold in slot.holds():
            if hold.claim.token == claim.token:
                drop(kind, slot, hold, outcome)
        for queued in list(slot.queue):
            if queued.token == claim.token:
                close_row(queue_title(kind, claim), outcome)
                slot.queue.remove(queued)


def wait_for_turn(kind: str, claim: Claim, timeout_sec: float, poll_sec: float) -> tuple[Device, list[Device]]:
    with locked_state() as state:
        refuse_second_claim(state, claim.name)
        slot = state[kind]
        device = None if slot.queue else free_device(kind, slot)
        if device:
            grant(state, kind, claim, device)
            return device, slot.pool
        if timeout_sec <= 0:
            raise TimedOut(describe(kind, slot))
        enqueue(state, kind, claim)
        print(f"waiting for {kind}\n{describe(kind, slot)}\nto withdraw: "
              f"{release_line(kind, claim.name, '--token ' + claim.token)}", flush=True)
    deadline = time.monotonic() + timeout_sec
    while True:
        time.sleep(max(0.0, min(poll_sec, deadline - time.monotonic())))
        with locked_state() as state:
            device = try_take(state, kind, claim)
            if device:
                return device, state[kind].pool
            if time.monotonic() >= deadline:
                raise TimedOut(describe(kind, state[kind]))


def stop_on_signal(signum: int, _frame: object) -> None:
    raise Stopped(signum)


def outcome_of(error: BaseException) -> str:
    if isinstance(error, TimedOut):
        return "timed out waiting"
    if isinstance(error, Stopped):
        return f"stopped by signal {error.signum}"
    return f"failed: {type(error).__name__}"


def claim_command(args: argparse.Namespace) -> None:
    claim = new_claim(args)
    for signum in STOP_SIGNALS:
        if signal.getsignal(signum) != signal.SIG_IGN:
            signal.signal(signum, stop_on_signal)
    try:
        device, pool = wait_for_turn(args.kind, claim, args.timeout_min * 60, args.poll_sec)
        if args.kind == "ios":
            boot(device)
        print(f'claimed {args.kind} for "{claim.name}" (owner pid {claim.owner_pid}): '
              f"{how_to_use(args.kind, pool, device)}\nWhen done:\n"
              f"  {release_line(args.kind, claim.name, '--token ' + claim.token)}", flush=True)
        # The caller has been told it holds the device: a later signal must not turn that into a failure.
        signal.pthread_sigmask(signal.SIG_BLOCK, STOP_SIGNALS)
    except BaseException as error:
        abandon(args.kind, claim, outcome_of(error))
        raise


def release_command(args: argparse.Namespace) -> None:
    with locked_state() as state:
        slot = state[args.kind]
        # A name is unique among new claims, but a copy from before pools can't see extras.json and may grant
        # the same name on the first device: the token tells them apart, and --force must not guess.
        holds = [hold for hold in slot.holds() if hold.claim.name == args.name]
        named = [hold.claim for hold in holds] + [claim for claim in slot.queue if claim.name == args.name]
        if not named:
            raise Refused(f'"{args.name}" neither holds nor waits for {args.kind}\n{describe(args.kind, slot)}')
        if args.force and len(named) > 1:
            raise Refused(f'{len(named)} claims are named "{args.name}" on {args.kind}: release each with its token\n'
                          f"{describe(args.kind, slot)}")
        claim = named[0] if args.force else next((claim for claim in named if claim.token == args.token), None)
        if claim is None:
            raise Refused(f'that is not the token of "{args.name}" on {args.kind}: this claim is someone else\'s')
        hold = next((hold for hold in holds if hold.claim is claim), None)
        forced = " by force" if args.force else ""
        if hold:
            drop(args.kind, slot, hold, f"released{forced}")
        else:
            close_row(queue_title(args.kind, claim), f"withdrawn from the queue{forced}")
            slot.queue.remove(claim)
        print(f'released {args.kind} for "{args.name}"\n{describe(args.kind, slot)}')


def status_command(args: argparse.Namespace) -> None:
    with locked_state(changes=False) as state:
        for kind in [args.kind] if args.kind else KINDS:
            print(describe(kind, state[kind]))


def setup_command(args: argparse.Namespace) -> None:
    with locked_state() as state:
        slot = state[args.kind]
        pool = build_pool(args.kind, args.size)
        removed = [device for device in slot.pool if device not in pool and device.id not in slot.extras]
        slot.pool = pool
        save_pool(lock_dir() / "pool.json", {kind: state[kind].pool for kind in KINDS})
        if args.kind == "ios" and removed:
            shut_down(removed)
        print(describe(args.kind, slot))


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    claim = commands.add_parser("claim")
    claim.add_argument("kind", choices=KINDS)
    claim.add_argument("name", help="who you are, unique among current users, e.g. 'rent check'")
    claim.add_argument("--session", required=True)
    claim.add_argument("--why", required=True)
    claim.add_argument("--timeout-min", type=float, default=120, help="0 fails at once if no device is free")
    claim.add_argument("--poll-sec", type=float, default=5)
    claim.add_argument("--pid", type=int, help="the process whose exit frees the device")
    claim.set_defaults(run=claim_command)
    release = commands.add_parser("release")
    release.add_argument("kind", choices=KINDS)
    release.add_argument("name")
    proof = release.add_mutually_exclusive_group(required=True)
    proof.add_argument("--token", help="the token claim printed")
    proof.add_argument("--force", action="store_true", help="release a claim whose user is gone")
    release.set_defaults(run=release_command)
    status = commands.add_parser("status")
    status.add_argument("kind", nargs="?", choices=KINDS)
    status.set_defaults(run=status_command)
    setup = commands.add_parser("setup", help="size a kind's pool, creating the simulators it needs")
    setup.add_argument("kind", choices=KINDS)
    setup.add_argument("--size", type=int, help=f"devices in the pool (default {DEFAULT_SIZE})")
    setup.set_defaults(run=setup_command)
    args = parser.parse_args()
    if args.command == "setup" and args.size is None:
        args.size = DEFAULT_SIZE[args.kind]
    return args


def main() -> None:
    args = parse_args()
    try:
        args.run(args)
    except Refused as refused:
        print(refused, file=sys.stderr)
        sys.exit(REFUSED)
    except TimedOut as timed_out:
        print(f"timed out waiting for {args.kind}\n{timed_out}", file=sys.stderr)
        sys.exit(TIMED_OUT)
    except Stopped as stopped:
        sys.exit(128 + stopped.signum)
    except (RuntimeError, OSError) as error:
        print(f"error: {error}", file=sys.stderr)
        sys.exit(ERROR)


if __name__ == "__main__":
    main()
