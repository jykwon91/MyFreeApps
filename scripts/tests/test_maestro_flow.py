"""scripts/agent/maestro-flow.sh with a fake maestro and xcrun."""
import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "agent" / "maestro-flow.sh"
APP = "org.example.app"
UDID = "TEST-UDID"
STEP_CAP = 65536


def fake_tools(tmp_path: Path, maestro_exit: int = 0) -> dict[str, str]:
    jdk = tmp_path / "jdk"
    (jdk / "bin").mkdir(parents=True)
    maestro = jdk / "bin" / "maestro"
    maestro.write_text(f'#!/bin/bash\necho "maestro $*"\ncat "${{@: -1}}"\nexit {maestro_exit}\n')
    xcrun = jdk / "bin" / "xcrun"
    xcrun.write_text("#!/bin/bash\necho \"xcrun $*\" >> \"$XCRUN_LOG\"\n")
    for tool in (maestro, xcrun):
        tool.chmod(0o755)
    return {**os.environ, "JAVA_HOME": str(jdk), "XCRUN_LOG": str(tmp_path / "xcrun.log")}


def run(tmp_path: Path, steps: bytes, name: str = "a1", work: Path | None = None, cwd: Path | None = None,
        maestro_exit: int = 0) -> subprocess.CompletedProcess[str]:
    work_dir = work if work is not None else tmp_path / "work"
    return subprocess.run(
        ["bash", str(SCRIPT), APP, UDID, str(work_dir), name],
        input=steps, capture_output=True, cwd=cwd or tmp_path, env=fake_tools(tmp_path, maestro_exit), timeout=60,
    )


def test_writes_the_flow_runs_it_and_takes_a_screenshot(tmp_path: Path) -> None:
    result = run(tmp_path, b"- tapOn: Home\n")
    assert result.returncode == 0
    flow = tmp_path / "work" / "flows" / "a1.yaml"
    assert flow.read_text() == f"appId: {APP}\n---\n- tapOn: Home\n"
    out = result.stdout.decode()
    assert f"maestro --device {UDID} test {flow}" in out
    assert f"shot: {tmp_path / 'work' / 'shots' / 'a1.png'}" in out
    assert f"simctl io {UDID} screenshot {tmp_path / 'work' / 'shots' / 'a1.png'}" in (tmp_path / "xcrun.log").read_text()


def test_a_failing_flow_fails_the_script(tmp_path: Path) -> None:
    assert run(tmp_path, b"- tapOn: Home\n", maestro_exit=3).returncode == 3


def test_steps_at_the_cap_are_accepted(tmp_path: Path) -> None:
    steps = b"#" * (STEP_CAP - 1) + b"\n"
    assert run(tmp_path, steps).returncode == 0


def test_steps_over_the_cap_are_refused_and_no_flow_is_written(tmp_path: Path) -> None:
    result = run(tmp_path, b"#" * (STEP_CAP + 1))
    assert result.returncode == 2
    assert "larger than 65536 bytes" in result.stderr.decode()
    assert not (tmp_path / "work" / "flows" / "a1.yaml").exists()


def test_an_endless_stdin_stops_at_the_cap(tmp_path: Path) -> None:
    producer = subprocess.Popen(["yes"], stdout=subprocess.PIPE)
    try:
        result = subprocess.run(
            ["bash", str(SCRIPT), APP, UDID, str(tmp_path / "work"), "a1"],
            stdin=producer.stdout, capture_output=True, cwd=tmp_path, env=fake_tools(tmp_path), timeout=60,
        )
    finally:
        producer.kill()
        producer.wait()
    assert result.returncode == 2
    assert not (tmp_path / "work" / "flows" / "a1.yaml").exists()
    assert not list((tmp_path / "work" / "flows").glob(".steps.*"))


def test_a_name_with_a_path_in_it_is_refused(tmp_path: Path) -> None:
    result = run(tmp_path, b"- tapOn: Home\n", name="../a1")
    assert result.returncode == 2
    assert not (tmp_path / "a1.yaml").exists()


def test_a_relative_work_dir_is_refused(tmp_path: Path) -> None:
    result = run(tmp_path, b"- tapOn: Home\n", work=Path("work"))
    assert result.returncode == 2
    assert "absolute" in result.stderr.decode()


def test_a_work_dir_inside_the_repo_is_refused() -> None:
    inside = ROOT / "scripts" / "agent" / "never-created-flows"
    result = subprocess.run(
        ["bash", str(SCRIPT), APP, UDID, str(inside), "a1"],
        input=b"- tapOn: Home\n", capture_output=True, cwd=ROOT, timeout=60,
    )
    assert result.returncode == 2
    assert "outside the repo" in result.stderr.decode()
    assert not inside.exists()


def test_the_wrong_number_of_arguments_prints_usage(tmp_path: Path) -> None:
    result = subprocess.run(["bash", str(SCRIPT), APP], input=b"", capture_output=True, cwd=tmp_path, timeout=60)
    assert result.returncode == 2
    assert "usage:" in result.stderr.decode()
