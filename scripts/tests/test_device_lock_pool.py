"""scripts/agent/device-lock.py with a pool of devices per kind: which device a claim gets, starting and
stopping simulators, and claims recorded by copies of the script from before pools."""
import dataclasses
import json
import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from device_lock_bench import ERROR, TIMED_OUT, Bench, finished, wait_until
from device_pool import FIRST
from process_identity import start_time

# The claim fields copies of device-lock.py from before pools read with Claim(**entry): one more key and
# they fail on every call.
OLD_CLAIM_FIELDS = {"token", "name", "session", "why", "owner_pid", "owner_started", "waiter_pid", "waiter_started",
                    "since"}


@pytest.fixture
def bench(tmp_path: Path) -> Iterator[Bench]:
    bench = Bench(tmp_path)
    yield bench
    bench.stop_all()


@pytest.fixture
def pooled(bench: Bench) -> Bench:
    result = bench.run("setup", "ios", "--size", "3")
    assert result.returncode == 0, result.stderr
    return bench


def udid(bench: Bench, name: str) -> str:
    return next(entry["id"] for entry in json.loads((bench.dir / "pool.json").read_text())["ios"] if entry["name"] == name)


def boot_by_hand(bench: Bench, name: str) -> None:
    simulators = json.loads(bench.simulators.read_text())
    next(device for device in simulators["devices"].values() if device["name"] == name)["state"] = "Booted"
    bench.simulators.write_text(json.dumps(simulators))


def old_claim(name: str, token: str, owner: int, waiter: int) -> dict:
    """A claim as copies of device-lock.py from before pools record it."""
    return {"token": token, "name": name, "session": "old", "why": "old check", "owner_pid": owner,
            "owner_started": start_time(owner), "waiter_pid": waiter, "waiter_started": start_time(waiter),
            "since": 1797785500.0}


def test_setup_creates_numbered_simulators_like_the_first_and_is_repeatable(bench: Bench) -> None:
    assert bench.run("setup", "ios", "--size", "3").returncode == 0
    assert bench.simulator_states() == {"mfa_iphone": "Booted", "mfa_iphone_2": "Shutdown", "mfa_iphone_3": "Shutdown"}
    creates = [call for call in bench.simctl_calls() if call[0] == "create"]
    assert [call[1] for call in creates] == ["mfa_iphone_2", "mfa_iphone_3"]
    assert all(call[2:] == ["com.apple.CoreSimulator.SimDeviceType.iPhone-17", "com.apple.CoreSimulator.SimRuntime.iOS-27-2"]
               for call in creates)
    pool = json.loads((bench.dir / "pool.json").read_text())
    assert pool["ios"][0] == dataclasses.asdict(FIRST["ios"])
    assert pool["android"] == [dataclasses.asdict(FIRST["android"])]

    assert bench.run("setup", "ios", "--size", "3").returncode == 0
    assert len([call for call in bench.simctl_calls() if call[0] == "create"]) == 2
    assert json.loads((bench.dir / "pool.json").read_text()) == pool


def test_setup_defaults_to_two_simulators_and_one_emulator(bench: Bench) -> None:
    assert bench.run("setup", "ios").returncode == 0
    assert bench.run("setup", "android").returncode == 0
    pool = json.loads((bench.dir / "pool.json").read_text())
    assert [entry["name"] for entry in pool["ios"]] == ["mfa_iphone", "mfa_iphone_2"]
    assert [entry["name"] for entry in pool["android"]] == ["mfa_pixel"]


def test_concurrent_claims_get_different_devices_until_the_pool_runs_out(pooled: Bench) -> None:
    claims = [pooled.claim("ios", name) for name in ("one", "two", "three")]
    assert [claim.returncode for claim in claims] == [0, 0, 0], [claim.stderr for claim in claims]
    assert pooled.holders("ios") == {"mfa_iphone": "one", "mfa_iphone_2": "two", "mfa_iphone_3": "three"}
    for claim, name in zip(claims, ("mfa_iphone", "mfa_iphone_2", "mfa_iphone_3")):
        assert f"export IOS_SIMULATOR={udid(pooled, name)}" in claim.stdout
    assert pooled.claim("ios", "four", None, "--timeout-min", "0").returncode == TIMED_OUT
    assert sorted(pooled.active_rows()) == [
        "## ACTIVE: device-lock: ios simulator held by one (session s1)",
        "## ACTIVE: device-lock: ios simulator mfa_iphone_2 held by two (session s1)",
        "## ACTIVE: device-lock: ios simulator mfa_iphone_3 held by three (session s1)",
    ]


def test_a_shut_down_simulator_is_booted_by_its_exact_udid(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    assert pooled.claim("ios", "two").returncode == 0
    second = udid(pooled, "mfa_iphone_2")
    assert ["boot", second] in pooled.simctl_calls()
    assert ["bootstatus", second] in pooled.simctl_calls()
    assert pooled.simulator_states()["mfa_iphone_2"] == "Booted"
    assert not any(call[0] == "boot" and call[1] == FIRST["ios"].id for call in pooled.simctl_calls())


def test_a_running_simulator_is_handed_out_before_a_shut_down_one(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    boot_by_hand(pooled, "mfa_iphone_3")
    assert pooled.claim("ios", "two").returncode == 0
    assert pooled.holders("ios") == {"mfa_iphone": "one", "mfa_iphone_3": "two"}
    assert not any(call[0] == "boot" for call in pooled.simctl_calls())


def test_no_simulator_is_booted_while_memory_is_under_pressure(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    pooled.env["DEVICE_LOCK_MEMORY_PRESSURE"] = "2"
    result = pooled.claim("ios", "two", None, "--timeout-min", "0")
    assert result.returncode == TIMED_OUT, result.stderr
    assert not any(call[0] == "boot" for call in pooled.simctl_calls())


def test_a_running_simulator_is_handed_out_even_under_pressure(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    boot_by_hand(pooled, "mfa_iphone_2")
    pooled.env["DEVICE_LOCK_MEMORY_PRESSURE"] = "4"
    result = pooled.claim("ios", "two", None, "--timeout-min", "0")
    assert result.returncode == 0, result.stderr
    assert pooled.holders("ios")["mfa_iphone_2"] == "two"


def test_releasing_an_extra_simulator_shuts_it_down_but_never_one_that_is_held(pooled: Bench) -> None:
    for name in ("one", "two", "three"):
        assert pooled.claim("ios", name).returncode == 0
    assert pooled.release("ios", "two").returncode == 0
    assert pooled.simulator_states() == {"mfa_iphone": "Booted", "mfa_iphone_2": "Shutdown", "mfa_iphone_3": "Booted"}
    assert pooled.release("ios", "one").returncode == 0
    assert pooled.simulator_states()["mfa_iphone"] == "Booted"
    assert pooled.simulator_states()["mfa_iphone_3"] == "Booted"
    shutdowns = [call[1] for call in pooled.simctl_calls() if call[0] == "shutdown"]
    assert shutdowns == [udid(pooled, "mfa_iphone_2")]
    assert not any(call[0] == "erase" for call in pooled.simctl_calls())


def test_a_simulator_is_kept_running_while_someone_waits(pooled: Bench) -> None:
    pooled.run("setup", "ios", "--size", "2")
    assert pooled.claim("ios", "one").returncode == 0
    assert pooled.claim("ios", "two").returncode == 0
    waiter = pooled.queue("ios", "three")
    assert pooled.release("ios", "two").returncode == 0
    code, out, err = finished(waiter)
    assert code == 0, err
    assert f"IOS_SIMULATOR={udid(pooled, 'mfa_iphone_2')}" in out
    assert not any(call[0] == "shutdown" for call in pooled.simctl_calls())


def test_a_dead_holder_of_an_extra_simulator_is_replaced(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    owner = pooled.owner()
    assert pooled.claim("ios", "gone", owner.pid).returncode == 0
    owner.kill()
    owner.wait()
    result = pooled.claim("ios", "next", None, "--timeout-min", "0")
    assert result.returncode == 0, result.stderr
    assert pooled.holders("ios")["mfa_iphone_2"] == "next"
    assert f"owner pid {owner.pid} is gone" in pooled.registry.read_text()
    assert "## STOPPED: device-lock: ios simulator mfa_iphone_2 held by gone" in pooled.registry.read_text()


def test_an_extra_simulator_is_released_by_token_or_force_only(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    assert pooled.claim("ios", "two").returncode == 0
    assert pooled.run("release", "ios", "two", "--token", "not-it").returncode == 1
    assert pooled.run("release", "ios", "two", "--force").returncode == 0
    assert pooled.holders("ios") == {"mfa_iphone": "one"}


def test_one_name_cannot_hold_an_extra_simulator_and_claim_again(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    assert pooled.claim("ios", "two").returncode == 0
    result = pooled.claim("android", "two")
    assert result.returncode == 1
    assert "already in use" in result.stderr


def test_a_waiter_keeps_its_place_through_a_simctl_hiccup(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    pooled.env["FAKE_SIMCTL_LIST_FAILS"] = "1"
    result = pooled.claim("ios", "two", None, "--timeout-min", "0")
    assert result.returncode == TIMED_OUT, result.stderr
    assert "none handed out this round" in result.stderr
    assert "Traceback" not in result.stderr


def test_a_failed_boot_gives_the_simulator_back(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    simulators = json.loads(pooled.simulators.read_text())
    del simulators["devices"][udid(pooled, "mfa_iphone_2")]  # deleted behind the pool's back
    pooled.simulators.write_text(json.dumps(simulators))
    result = pooled.claim("ios", "two", None, "--timeout-min", "0")
    assert result.returncode == ERROR
    assert "not installed" in result.stderr
    assert pooled.holders("ios") == {"mfa_iphone": "one"}
    assert len(pooled.active_rows()) == 1


def test_status_lists_every_device_of_a_pool(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    status = pooled.run("status", "ios").stdout
    assert 'ios mfa_iphone: held by "one"' in status
    assert "ios mfa_iphone_2: free" in status
    assert "ios mfa_iphone_3: free" in status


def test_state_json_keeps_the_format_older_copies_read(pooled: Bench) -> None:
    for name in ("one", "two", "three"):
        assert pooled.claim("ios", name).returncode == 0
    pooled.queue("ios", "four")
    state = pooled.state()
    for kind in ("ios", "android"):
        assert set(state[kind]) == {"holder", "queue"}
        for claim in [state[kind]["holder"], *state[kind]["queue"]]:
            assert claim is None or set(claim) == OLD_CLAIM_FIELDS
    assert (state["ios"]["holder"]["name"], pooled.waiting("ios")) == ("one", ["four"])
    assert '"two"' not in json.dumps(state)


def test_a_copy_from_before_pools_shares_the_lock_and_keeps_to_the_first_device(pooled: Bench) -> None:
    old = pooled.old_script
    assert pooled.claim("ios", "one").returncode == 0
    assert pooled.claim("ios", "two").returncode == 0
    assert 'ios: held by "one"' in pooled.run("status", "ios", script=old).stdout
    assert pooled.claim("ios", "old-late", None, "--timeout-min", "0", script=old).returncode == TIMED_OUT
    waiter = pooled.spawn(pooled.claim_command("ios", "old-waiter", os.getpid(), script=old))
    wait_until(lambda: "old-waiter" in pooled.waiting("ios"), "old waiter queued")
    assert pooled.release("ios", "one").returncode == 0
    code, out, err = finished(waiter)
    assert code == 0, err
    assert pooled.holders("ios") == {"mfa_iphone": "old-waiter", "mfa_iphone_2": "two"}
    assert pooled.run("release", "ios", "old-waiter", "--token", pooled.token("ios", "old-waiter"),
                      script=old).returncode == 0
    assert pooled.holders("ios") == {"mfa_iphone_2": "two"}  # the old copy's rewrites kept it
    assert pooled.release("ios", "two").returncode == 0
    assert pooled.active_rows() == []


def test_a_name_granted_twice_across_copies_is_released_by_token_never_by_force(pooled: Bench) -> None:
    assert pooled.claim("ios", "one").returncode == 0
    assert pooled.claim("ios", "check").returncode == 0  # on mfa_iphone_2
    assert pooled.release("ios", "one").returncode == 0
    # A pre-pool copy can't see the extra hold, so it grants the same name on the first device.
    assert pooled.claim("ios", "check", script=pooled.old_script).returncode == 0
    extra_token = pooled.extras()["ios"][0]["claim"]["token"]
    first_token = pooled.state()["ios"]["holder"]["token"]
    forced = pooled.run("release", "ios", "check", "--force")
    assert forced.returncode == 1
    assert "release each with its token" in forced.stderr
    assert pooled.run("release", "ios", "check", "--token", extra_token).returncode == 0
    assert pooled.holders("ios") == {"mfa_iphone": "check"}
    assert pooled.run("release", "ios", "check", "--token", first_token).returncode == 0
    assert pooled.holders("ios") == {}
    assert pooled.active_rows() == []


def test_a_waiter_from_before_pools_first_in_line_holds_up_the_extra_devices(pooled: Bench) -> None:
    """Known while old copies run: it can only take the first device, and FIFO keeps the rest behind it."""
    assert pooled.claim("ios", "one").returncode == 0
    pooled.spawn(pooled.claim_command("ios", "old-waiter", os.getpid(), script=pooled.old_script))
    wait_until(lambda: "old-waiter" in pooled.waiting("ios"), "old waiter queued")
    assert pooled.claim("ios", "new", None, "--timeout-min", "0").returncode == TIMED_OUT
    assert pooled.holders("ios") == {"mfa_iphone": "one"}


def test_claims_recorded_before_pools_keep_their_device_and_token(pooled: Bench) -> None:
    owner, waiter = pooled.owner(), pooled.owner()
    (pooled.dir / "state.json").write_text(json.dumps({
        "android": {"holder": old_claim("android check", "aaaaaaaaaaaa", owner.pid, owner.pid), "queue": []},
        "ios": {"holder": old_claim("ios check", "bbbbbbbbbbbb", owner.pid, owner.pid),
                "queue": [old_claim("ios waiter", "cccccccccccc", owner.pid, waiter.pid)]},
    }))
    status = pooled.run("status").stdout
    assert 'ios mfa_iphone: held by "ios check"' in status
    assert '1. "ios waiter"' in status
    assert 'android: held by "android check"' in status
    # It was first in line before pools: a newcomer waits behind it.
    assert pooled.claim("ios", "newcomer", None, "--timeout-min", "0").returncode == TIMED_OUT
    assert pooled.run("release", "ios", "ios check", "--token", "bbbbbbbbbbbb").returncode == 0
    assert pooled.run("release", "android", "android check", "--token", "aaaaaaaaaaaa").returncode == 0
    assert pooled.run("release", "ios", "ios waiter", "--token", "cccccccccccc").returncode == 0
    assert pooled.state() == {"android": {"holder": None, "queue": []}, "ios": {"holder": None, "queue": []}}


def test_a_holder_recorded_before_pools_keeps_the_first_simulator_while_others_get_more(pooled: Bench) -> None:
    owner = pooled.owner()
    (pooled.dir / "state.json").write_text(json.dumps({
        "android": {"holder": None, "queue": []},
        "ios": {"holder": old_claim("ios check", "bbbbbbbbbbbb", owner.pid, owner.pid), "queue": []},
    }))
    result = pooled.claim("ios", "newcomer", None, "--timeout-min", "0")
    assert result.returncode == 0, result.stderr
    assert pooled.holders("ios") == {"mfa_iphone": "ios check", "mfa_iphone_2": "newcomer"}
    assert not any(call[0] == "shutdown" and call[1] == FIRST["ios"].id for call in pooled.simctl_calls())


def test_an_android_pool_needs_its_avds_and_names_their_serials(bench: Bench, tmp_path: Path) -> None:
    result = bench.run("setup", "android", "--size", "2")
    assert result.returncode == ERROR
    assert "mfa_pixel_2" in result.stderr
    (tmp_path / "avd").mkdir()
    (tmp_path / "avd" / "mfa_pixel_2.ini").write_text("")
    assert bench.run("setup", "android", "--size", "2").returncode == 0
    first, second = bench.claim("android", "one"), bench.claim("android", "two")
    assert "export ANDROID_AVD=mfa_pixel ANDROID_SERIAL=emulator-5554" in first.stdout
    assert "export ANDROID_AVD=mfa_pixel_2 ANDROID_SERIAL=emulator-5556" in second.stdout
    assert not any(call[0] in ("boot", "shutdown") for call in bench.simctl_calls())


@pytest.mark.parametrize("pool", ["{not json", '{"ios": [{"name": "someone", "id": "X"}]}'])
def test_a_bad_pool_file_is_named(bench: Bench, pool: str) -> None:
    bench.dir.mkdir()
    (bench.dir / "pool.json").write_text(pool)
    result = bench.run("status")
    assert result.returncode == ERROR
    assert "pool.json" in result.stderr
    assert "Traceback" not in result.stderr
