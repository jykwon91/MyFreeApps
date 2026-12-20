# Frozen copy of scripts/agent/device-lock.py as it was before device pools (origin/main 5d53de41c). Copies
# like it keep running from older worktrees against the same state; test_device_lock_pool.py runs it next
# to the current script. Do not edit.
"""One user at a time for the Mac's Android emulator and iOS simulator, first come first served.

  device-lock.py claim <android|ios> "<name>" --session ID --why TEXT [--timeout-min 120] [--poll-sec 5] [--pid N]
  device-lock.py release <android|ios> "<name>" (--token T | --force)
  device-lock.py status [android|ios]

claim waits for its turn and exits 0 holding the device, 3 on timeout, 1 if refused or withdrawn, 2 on
an error (registry, state file, ps). It prints a token; release needs it, because names are shared by
every session. --force releases a claim whose user is gone. The hold lasts until release, or until the owner process exits: --pid, by default the `claude` process this
runs under. A queued claim also leaves the queue when its own process exits. Dead processes are found
by exact PID and start time, and nothing is ever killed.

One name holds or waits for one device at a time. A user who needs both devices uses them one after the
other: holding one while waiting for the other under a second name can deadlock until a timeout.
Waits and holds are written to the background process registry (bg-registry.py); don't add rows by hand.
DEVICE_LOCK_DIR overrides ~/.claude/device-lock (tests).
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

from process_identity import ProbeError, find_ancestor, start_time

DEVICES = {"android": "emulator", "ios": "simulator"}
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
class Slot:
    holder: Optional[Claim] = None
    queue: list[Claim] = dataclasses.field(default_factory=list)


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


def load(path: Path) -> State:
    raw = json.loads(path.read_text()) if path.exists() else {}
    state = {}
    for device in DEVICES:
        slot = raw.get(device, {})
        holder = slot.get("holder")
        state[device] = Slot(Claim(**holder) if holder else None, [Claim(**entry) for entry in slot.get("queue", [])])
    return state


def load_or_explain(path: Path) -> State:
    try:
        return load(path)
    except (ValueError, TypeError, AttributeError) as error:
        raise RuntimeError(f"unreadable state file {path}: {error}") from error


def save(path: Path, state: State) -> None:
    # Written aside and renamed, so a process killed mid-write leaves the old state whole.
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps({device: dataclasses.asdict(slot) for device, slot in state.items()}, indent=2))
    os.replace(temporary, path)


def hold_title(device: str, claim: Claim) -> str:
    return f"device-lock: {device} {DEVICES[device]} held by {claim.name}"


def queue_title(device: str, claim: Claim) -> str:
    # No "emulator"/"simulator" here: a waiter's row must not read as a device in use.
    return f"device-lock queue: {device}, {claim.name}"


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
                      "--writes", f"{lock_dir()}/state.json and these rows", "--deadline", deadline)
    if result.returncode != 0:
        raise RuntimeError(f"could not register '{title}': {result.stderr.strip()}")


def close_row(title: str, outcome: str) -> None:
    result = registry("stop", title, "--outcome", outcome)
    if result.returncode != 0:
        # The lock is the truth; a row someone already closed by hand must not wedge the device.
        print(f"warning: registry row not closed: {result.stderr.strip()}", file=sys.stderr)


def release_line(device: str, name: str, proof: str) -> str:
    return f"python3 {shlex.quote(str(SCRIPT))} release {device} '{name}' {proof}"


def grant(state: State, device: str, claim: Claim) -> None:
    stop = f"its user releases it with its token; if abandoned: {release_line(device, claim.name, '--force')}"
    open_row(hold_title(device, claim), claim, claim.why, stop, f"released by its user, or when pid {claim.owner_pid} exits")
    claim.since = time.time()  # from here on, how long it has held
    state[device].holder = claim


def enqueue(state: State, device: str, claim: Claim) -> None:
    stop = f"stop its background task, or kill {claim.waiter_pid} after ps -p {claim.waiter_pid} -o command= shows device-lock.py"
    open_row(queue_title(device, claim), claim, f"waiting for {device}: {claim.why}", stop, "ends when claimed or timed out")
    state[device].queue.append(claim)


def dead_reason(claim: Claim, queued: bool) -> Optional[str]:
    if start_time(claim.owner_pid) != claim.owner_started:
        return f"owner pid {claim.owner_pid} is gone"
    if queued and start_time(claim.waiter_pid) != claim.waiter_started:
        return f"waiting pid {claim.waiter_pid} is gone"
    return None


def reap(state: State) -> None:
    """Drop holders whose owner exited, and waiters that exited or lost their owner."""
    for device, slot in state.items():
        if slot.holder:
            reason = dead_reason(slot.holder, queued=False)
            if reason:
                close_row(hold_title(device, slot.holder), f"dropped: {reason}")
                slot.holder = None
        for claim in list(slot.queue):
            reason = dead_reason(claim, queued=True)
            if reason:
                close_row(queue_title(device, claim), f"dropped: {reason}")
                slot.queue.remove(claim)


@contextlib.contextmanager
def locked_state() -> Iterator[State]:
    """The state, with dead claims already dropped, held exclusively and saved on a clean exit."""
    directory = lock_dir()
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / "state.json"
    # A stop signal waits until the state and the registry agree again.
    with open(directory / "lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        previous = signal.pthread_sigmask(signal.SIG_BLOCK, STOP_SIGNALS)
        try:
            state = load_or_explain(path)
            reap(state)
            save(path, state)
            yield state
            save(path, state)
        finally:
            signal.pthread_sigmask(signal.SIG_SETMASK, previous)


def minutes_since(moment: float) -> str:
    return f"{int((time.time() - moment) // 60)}m"


def describe(device: str, slot: Slot) -> str:
    if slot.holder:
        held = slot.holder
        lines = [f'{device}: held by "{held.name}" (session {held.session}, owner pid {held.owner_pid}, '
                 f"for {minutes_since(held.since)}): {held.why}"]
    else:
        lines = [f"{device}: free"]
    for place, claim in enumerate(slot.queue, 1):
        lines.append(f'  waiting {place}. "{claim.name}" (session {claim.session}, {minutes_since(claim.since)}): {claim.why}')
    return "\n".join(lines)


def refuse_second_claim(state: State, name: str) -> None:
    for device, slot in state.items():
        for claim in [slot.holder, *slot.queue]:
            if claim and claim.name == name:
                raise Refused(f'"{name}" is already in use for {device} (session {claim.session}, owner pid '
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


def try_take(state: State, device: str, claim: Claim) -> bool:
    """A queued claim's turn: it is first in line and the device is free."""
    slot = state[device]
    if not any(queued.token == claim.token for queued in slot.queue):
        raise Refused(f'"{claim.name}" is no longer queued for {device}: released, or its owner exited')
    if slot.holder or slot.queue[0].token != claim.token:
        return False
    grant(state, device, claim)
    close_row(queue_title(device, claim), "claimed the device")
    slot.queue.pop(0)
    return True


def abandon(device: str, claim: Claim, outcome: str) -> None:
    with locked_state() as state:
        slot = state[device]
        if slot.holder and slot.holder.token == claim.token:
            close_row(hold_title(device, claim), outcome)
            slot.holder = None
        for queued in list(slot.queue):
            if queued.token == claim.token:
                close_row(queue_title(device, claim), outcome)
                slot.queue.remove(queued)


def wait_for_turn(device: str, claim: Claim, timeout_sec: float, poll_sec: float) -> None:
    with locked_state() as state:
        refuse_second_claim(state, claim.name)
        slot = state[device]
        if not slot.holder and not slot.queue:
            grant(state, device, claim)
            return
        if timeout_sec <= 0:
            raise TimedOut(describe(device, slot))
        enqueue(state, device, claim)
        print(f"waiting for {device}\n{describe(device, slot)}\nto withdraw: "
              f"{release_line(device, claim.name, '--token ' + claim.token)}", flush=True)
    deadline = time.monotonic() + timeout_sec
    while True:
        time.sleep(max(0.0, min(poll_sec, deadline - time.monotonic())))
        with locked_state() as state:
            if try_take(state, device, claim):
                return
            if time.monotonic() >= deadline:
                raise TimedOut(describe(device, state[device]))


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
        wait_for_turn(args.device, claim, args.timeout_min * 60, args.poll_sec)
        print(f'claimed {args.device} for "{claim.name}" (owner pid {claim.owner_pid}). When done:\n'
              f"  {release_line(args.device, claim.name, '--token ' + claim.token)}", flush=True)
        # The caller has been told it holds the device: a later signal must not turn that into a failure.
        signal.pthread_sigmask(signal.SIG_BLOCK, STOP_SIGNALS)
    except BaseException as error:
        abandon(args.device, claim, outcome_of(error))
        raise


def release_command(args: argparse.Namespace) -> None:
    with locked_state() as state:
        slot = state[args.device]
        claim = next((claim for claim in [slot.holder, *slot.queue] if claim and claim.name == args.name), None)
        if not claim:
            raise Refused(f'"{args.name}" neither holds nor waits for {args.device}\n{describe(args.device, slot)}')
        if not args.force and args.token != claim.token:
            raise Refused(f'that is not the token of "{args.name}" on {args.device}: this claim is someone else\'s')
        forced = " by force" if args.force else ""
        if claim is slot.holder:
            close_row(hold_title(args.device, claim), f"released{forced}")
            slot.holder = None
        else:
            close_row(queue_title(args.device, claim), f"withdrawn from the queue{forced}")
            slot.queue.remove(claim)
        print(f'released {args.device} for "{args.name}"\n{describe(args.device, slot)}')


def status_command(args: argparse.Namespace) -> None:
    with locked_state() as state:
        for device in [args.device] if args.device else DEVICES:
            print(describe(device, state[device]))


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)
    claim = commands.add_parser("claim")
    claim.add_argument("device", choices=DEVICES)
    claim.add_argument("name", help="who you are, unique among current users, e.g. 'rent check'")
    claim.add_argument("--session", required=True)
    claim.add_argument("--why", required=True)
    claim.add_argument("--timeout-min", type=float, default=120, help="0 fails at once if the device isn't free")
    claim.add_argument("--poll-sec", type=float, default=5)
    claim.add_argument("--pid", type=int, help="the process whose exit frees the device")
    claim.set_defaults(run=claim_command)
    release = commands.add_parser("release")
    release.add_argument("device", choices=DEVICES)
    release.add_argument("name")
    proof = release.add_mutually_exclusive_group(required=True)
    proof.add_argument("--token", help="the token claim printed")
    proof.add_argument("--force", action="store_true", help="release a claim whose user is gone")
    release.set_defaults(run=release_command)
    status = commands.add_parser("status")
    status.add_argument("device", nargs="?", choices=DEVICES)
    status.set_defaults(run=status_command)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    try:
        args.run(args)
    except Refused as refused:
        print(refused, file=sys.stderr)
        sys.exit(REFUSED)
    except TimedOut as timed_out:
        print(f"timed out waiting for {args.device}\n{timed_out}", file=sys.stderr)
        sys.exit(TIMED_OUT)
    except Stopped as stopped:
        sys.exit(128 + stopped.signum)
    except (RuntimeError, OSError) as error:
        print(f"error: {error}", file=sys.stderr)
        sys.exit(ERROR)


if __name__ == "__main__":
    main()
