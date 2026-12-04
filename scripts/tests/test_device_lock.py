"""scripts/agent/device-lock.py: one holder per device, a FIFO queue, and recovery from dead processes."""
import contextlib
import fcntl
import json
import os
import signal
import subprocess
import sys
import time
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Optional

import pytest

AGENT = Path(__file__).resolve().parents[1] / "agent"
SCRIPT = AGENT / "device-lock.py"
sys.path.insert(0, str(AGENT))

from process_identity import find_ancestor

ERROR = 2
TIMED_OUT = 3


def wait_until(condition: Callable[[], bool], what: str) -> None:
    deadline = time.monotonic() + 20
    while not condition():
        assert time.monotonic() < deadline, f"never happened: {what}"
        time.sleep(0.05)


class Bench:
    """A private lock directory and registry, and every process the test starts."""

    def __init__(self, tmp_path: Path) -> None:
        self.dir = tmp_path / "lock"
        self.registry = tmp_path / "registry.md"
        self.env = {**os.environ, "DEVICE_LOCK_DIR": str(self.dir), "BG_REGISTRY": str(self.registry)}
        self.processes: list[subprocess.Popen[str]] = []

    def spawn(self, command: list[str]) -> "subprocess.Popen[str]":
        process = subprocess.Popen(command, env=self.env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        self.processes.append(process)
        return process

    def owner(self) -> "subprocess.Popen[str]":
        return self.spawn([sys.executable, "-c", "import time; time.sleep(120)"])

    def claim_command(self, device: str, name: str, owner: int, *args: str) -> list[str]:
        return [sys.executable, str(SCRIPT), "claim", device, name, "--session", "s1", "--why", "check",
                "--pid", str(owner), "--poll-sec", "0.1", *args]

    def claim(self, device: str, name: str, owner: Optional[int] = None, *args: str) -> "subprocess.CompletedProcess[str]":
        command = self.claim_command(device, name, owner or os.getpid(), *args)
        return subprocess.run(command, env=self.env, capture_output=True, text=True, timeout=30)

    def queue(self, device: str, name: str, owner: Optional[int] = None) -> "subprocess.Popen[str]":
        process = self.spawn(self.claim_command(device, name, owner or os.getpid()))
        wait_until(lambda: name in self.waiting(device), f"{name} queued for {device}")
        return process

    def run(self, *args: str) -> "subprocess.CompletedProcess[str]":
        return subprocess.run([sys.executable, str(SCRIPT), *args], env=self.env, capture_output=True, text=True, timeout=30)

    def token(self, device: str, name: str) -> str:
        slot = self.state()[device]
        return next(entry["token"] for entry in [slot["holder"], *slot["queue"]] if entry and entry["name"] == name)

    def release(self, device: str, name: str) -> "subprocess.CompletedProcess[str]":
        return self.run("release", device, name, "--token", self.token(device, name))

    def state(self) -> dict:
        path = self.dir / "state.json"
        return json.loads(path.read_text()) if path.exists() else {}

    def holder(self, device: str) -> Optional[str]:
        entry = self.state().get(device, {}).get("holder")
        return entry["name"] if entry else None

    def waiting(self, device: str) -> list[str]:
        return [entry["name"] for entry in self.state().get(device, {}).get("queue", [])]

    def active_rows(self) -> list[str]:
        if not self.registry.exists():
            return []
        return [line for line in self.registry.read_text().splitlines() if line.startswith("## ACTIVE:")]


@pytest.fixture
def bench(tmp_path: Path) -> Iterator[Bench]:
    bench = Bench(tmp_path)
    yield bench
    for process in bench.processes:
        if process.poll() is None:
            process.kill()
        process.communicate()


def finished(process: "subprocess.Popen[str]") -> "tuple[int, str, str]":
    out, err = process.communicate(timeout=30)
    return process.returncode, out, err


def test_a_free_device_is_claimed_shown_and_registered(bench: Bench) -> None:
    result = bench.claim("ios", "alpha")
    assert result.returncode == 0, result.stderr
    assert "claimed ios" in result.stdout
    status = bench.run("status")
    assert status.returncode == 0, status.stderr
    assert 'ios: held by "alpha"' in status.stdout
    assert "android: free" in status.stdout
    assert bench.active_rows() == ["## ACTIVE: device-lock: ios simulator held by alpha (session s1)"]


def test_release_frees_the_device_and_closes_its_row(bench: Bench) -> None:
    assert bench.claim("android", "alpha").returncode == 0
    result = bench.release("android", "alpha")
    assert result.returncode == 0, result.stderr
    assert bench.holder("android") is None
    assert bench.active_rows() == []
    assert "## STOPPED: device-lock: android emulator held by alpha" in bench.registry.read_text()


def test_waiters_are_served_in_the_order_they_arrived(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    second = bench.queue("ios", "second")
    third = bench.queue("ios", "third")
    status = bench.run("status", "ios").stdout
    assert status.index('1. "second"') < status.index('2. "third"')

    assert bench.release("ios", "first").returncode == 0
    code, out, err = finished(second)
    assert code == 0, err
    assert "claimed ios" in out
    assert (bench.holder("ios"), bench.waiting("ios")) == ("second", ["third"])
    assert third.poll() is None

    assert bench.release("ios", "second").returncode == 0
    assert finished(third)[0] == 0
    assert bench.holder("ios") == "third"
    assert bench.active_rows() == ["## ACTIVE: device-lock: ios simulator held by third (session s1)"]


def test_a_newcomer_cannot_jump_the_queue_when_the_device_falls_free(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    command = bench.claim_command("ios", "second", os.getpid(), "--poll-sec", "60")  # won't look again during the test
    bench.spawn(command)
    wait_until(lambda: "second" in bench.waiting("ios"), "second queued")
    assert bench.release("ios", "first").returncode == 0
    result = bench.claim("ios", "newcomer", None, "--timeout-min", "0")
    assert result.returncode == TIMED_OUT, result.stderr
    assert (bench.holder("ios"), bench.waiting("ios")) == (None, ["second"])


def test_a_waiting_row_does_not_look_like_a_device_in_use(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    bench.queue("ios", "second")
    rows = [row for row in bench.active_rows() if "second" in row]
    assert rows == ["## ACTIVE: device-lock queue: ios, second (session s1)"]


def test_only_one_of_many_simultaneous_claims_wins(bench: Bench) -> None:
    racers = [bench.spawn(bench.claim_command("ios", f"racer{i}", os.getpid(), "--timeout-min", "0")) for i in range(8)]
    codes = [finished(racer)[0] for racer in racers]
    assert sorted(codes) == [0] + [TIMED_OUT] * 7
    assert len(bench.active_rows()) == 1


def test_a_claim_times_out_naming_the_holder_and_leaves_the_queue(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    result = bench.claim("ios", "second", None, "--timeout-min", "0.005")
    assert result.returncode == TIMED_OUT, result.stderr
    assert 'held by "first"' in result.stderr
    assert bench.waiting("ios") == []
    assert len(bench.active_rows()) == 1


def test_a_holder_whose_process_died_is_replaced(bench: Bench) -> None:
    owner = bench.owner()
    assert bench.claim("ios", "gone", owner.pid).returncode == 0
    owner.kill()
    owner.wait()
    result = bench.claim("ios", "next", None, "--timeout-min", "0")
    assert result.returncode == 0, result.stderr
    assert bench.holder("ios") == "next"
    assert bench.active_rows() == ["## ACTIVE: device-lock: ios simulator held by next (session s1)"]
    assert f"owner pid {owner.pid} is gone" in bench.registry.read_text()


def test_an_unreaped_zombie_holder_counts_as_dead(bench: Bench) -> None:
    owner = bench.owner()
    assert bench.claim("ios", "zombie", owner.pid).returncode == 0
    owner.kill()  # not waited for: the PID stays in the process table
    wait_until(lambda: "ios: free" in bench.run("status", "ios").stdout, "zombie holder dropped")


def test_a_reused_pid_is_not_mistaken_for_the_holder(bench: Bench) -> None:
    assert bench.claim("ios", "old").returncode == 0
    state = bench.state()
    state["ios"]["holder"]["owner_started"] = "Thu Jan  1 00:00:00 1970"
    (bench.dir / "state.json").write_text(json.dumps(state))
    result = bench.claim("ios", "new", None, "--timeout-min", "0")
    assert result.returncode == 0, result.stderr


def test_a_queued_waiter_that_died_is_skipped(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    dead = bench.queue("ios", "dead")
    live = bench.queue("ios", "live")
    dead.kill()  # no chance to clean up after itself
    dead.wait()
    assert bench.release("ios", "first").returncode == 0
    code, _, err = finished(live)
    assert code == 0, err
    assert bench.holder("ios") == "live"
    assert bench.active_rows() == ["## ACTIVE: device-lock: ios simulator held by live (session s1)"]


def test_a_waiter_whose_owner_died_gives_up_its_place(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    owner = bench.owner()
    orphan = bench.queue("ios", "orphan", owner.pid)
    owner.kill()
    owner.wait()
    code, _, err = finished(orphan)
    assert code == 1
    assert "no longer queued" in err
    assert bench.waiting("ios") == []


@pytest.mark.parametrize("signum", [signal.SIGTERM, signal.SIGINT, signal.SIGHUP])
def test_a_stopped_waiter_removes_itself_and_its_row(bench: Bench, signum: signal.Signals) -> None:
    assert bench.claim("ios", "first").returncode == 0
    waiter = bench.queue("ios", "stopped")
    waiter.send_signal(signum)
    assert finished(waiter)[0] == 128 + signum
    assert bench.waiting("ios") == []
    assert len(bench.active_rows()) == 1


def test_releasing_a_queued_name_withdraws_its_waiter(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    waiter = bench.queue("ios", "second")
    assert bench.release("ios", "second").returncode == 0
    assert finished(waiter)[0] == 1
    assert bench.holder("ios") == "first"
    assert len(bench.active_rows()) == 1


def test_releasing_a_name_that_has_no_claim_fails(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    result = bench.run("release", "ios", "someone else", "--force")
    assert result.returncode == 1
    assert 'held by "first"' in result.stderr
    assert bench.holder("ios") == "first"


@pytest.mark.parametrize("proof", [[], ["--token", "not-it"]])
def test_a_claim_cannot_be_released_by_its_name_alone(bench: Bench, proof: list[str]) -> None:
    assert bench.claim("ios", "phone check").returncode == 0
    waiter = bench.queue("ios", "queued check")
    for name in ("phone check", "queued check"):
        assert bench.run("release", "ios", name, *proof).returncode != 0
    assert (bench.holder("ios"), bench.waiting("ios")) == ("phone check", ["queued check"])
    assert waiter.poll() is None


def test_claim_prints_the_command_that_releases_it(bench: Bench) -> None:
    result = bench.claim("ios", "alpha")
    token = bench.token("ios", "alpha")
    assert f"release ios 'alpha' --token {token}" in result.stdout
    assert token not in bench.run("status").stdout


def test_force_releases_an_abandoned_claim(bench: Bench) -> None:
    assert bench.claim("ios", "abandoned").returncode == 0
    result = bench.run("release", "ios", "abandoned", "--force")
    assert result.returncode == 0, result.stderr
    assert bench.holder("ios") is None
    assert "released by force" in bench.registry.read_text()


def test_a_claim_stopped_just_after_the_grant_does_not_keep_the_device(bench: Bench) -> None:
    read_end, write_end = os.pipe()
    try:
        os.set_blocking(write_end, False)
        with pytest.raises(BlockingIOError):
            while True:
                os.write(write_end, b"x" * 512)
        os.set_blocking(write_end, True)  # the claim's "claimed" message now blocks
        process = subprocess.Popen(bench.claim_command("ios", "late", os.getpid()), env=bench.env, stdout=write_end)
        bench.processes.append(process)
        wait_until(lambda: bench.holder("ios") == "late", "granted")
        with open(bench.dir / "lock") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)  # returns once the grant has let go of the state
        process.send_signal(signal.SIGTERM)
        wait_until(lambda: bench.holder("ios") is None, "hold given up")
        os.set_blocking(read_end, False)

        def drained_and_exited() -> bool:
            with contextlib.suppress(BlockingIOError):
                os.read(read_end, 65536)
            return process.poll() is not None

        wait_until(drained_and_exited, "claim exited")
        assert process.returncode == 128 + signal.SIGTERM
    finally:
        os.close(read_end)
        os.close(write_end)
    assert bench.holder("ios") is None
    assert bench.active_rows() == []


def test_a_hung_registry_fails_the_claim_instead_of_hanging_it(bench: Bench) -> None:
    bench.env["DEVICE_LOCK_REGISTRY_TIMEOUT_SEC"] = "1"
    with open(f"{bench.registry}.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        result = bench.claim("ios", "stuck")
    assert result.returncode == ERROR, result.stderr
    assert "registry" in result.stderr
    assert "Traceback" not in result.stderr
    assert bench.holder("ios") is None


def test_a_waiter_whose_turn_cannot_be_registered_leaves_the_queue(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    waiter = bench.queue("ios", "second")
    token = bench.token("ios", "first")
    bench.registry.rename(bench.registry.with_suffix(".bak"))
    bench.registry.mkdir()  # every registry write now fails
    assert bench.run("release", "ios", "first", "--token", token).returncode == 0
    code, _, err = finished(waiter)
    assert code == ERROR, err
    assert (bench.holder("ios"), bench.waiting("ios")) == (None, [])


@pytest.mark.parametrize("content", ["{not json", '{"ios": {"holder": {"unknown": 1}}}'])
def test_an_unreadable_state_file_is_named(bench: Bench, content: str) -> None:
    bench.dir.mkdir()
    (bench.dir / "state.json").write_text(content)
    result = bench.run("status")
    assert result.returncode == ERROR
    assert str(bench.dir / "state.json") in result.stderr
    assert "Traceback" not in result.stderr


@pytest.mark.parametrize("field", ["--why", "--session"])
@pytest.mark.parametrize("value", ["", "two\n## ACTIVE: forged (session x)"])
def test_text_that_would_break_a_registry_row_is_refused(bench: Bench, field: str, value: str) -> None:
    result = bench.claim("ios", "alpha", None, field, value)
    assert result.returncode == 1, result.stderr
    assert bench.active_rows() == []


@pytest.mark.parametrize("device", ["ios", "android"])
def test_one_name_cannot_hold_or_wait_for_two_claims(bench: Bench, device: str) -> None:
    """Holding one device while waiting for the other is how two agents deadlock."""
    assert bench.claim("ios", "greedy").returncode == 0
    result = bench.claim(device, "greedy")
    assert result.returncode == 1
    assert "already in use" in result.stderr
    assert "--force" not in result.stderr
    assert bench.holder("ios") == "greedy"
    assert bench.waiting(device) == []


def test_a_queued_name_cannot_take_the_other_device(bench: Bench) -> None:
    assert bench.claim("ios", "first").returncode == 0
    bench.queue("ios", "second")
    result = bench.claim("android", "second")
    assert result.returncode == 1
    assert bench.holder("android") is None


def test_a_dead_pid_cannot_own_a_claim(bench: Bench) -> None:
    owner = bench.owner()
    owner.kill()
    owner.wait()
    result = bench.claim("ios", "nobody", owner.pid)
    assert result.returncode == 1
    assert "not running" in result.stderr
    assert bench.holder("ios") is None


def test_the_owner_defaults_to_the_claude_process_above(bench: Bench, tmp_path: Path) -> None:
    claude = tmp_path / "claude"
    claude.symlink_to("/bin/bash")
    command = f'"{sys.executable}" "{SCRIPT}" claim ios auto --session s1 --why w; echo "shell $$"'
    result = subprocess.run([str(claude), "-c", command], env=bench.env, capture_output=True, text=True, timeout=30)
    assert result.returncode == 0, result.stderr
    shell = int(result.stdout.split("shell ")[1])
    assert f"owner pid {shell}" in result.stdout


def test_the_ancestor_search_stops_without_a_match() -> None:
    table = {30: (20, "/bin/zsh"), 20: (1, "/usr/bin/login")}
    assert find_ancestor("claude", 30, table.__getitem__) is None
    table[20] = (1, "/Users/x/Application Support/claude")
    assert find_ancestor("claude", 30, table.__getitem__) == 20
