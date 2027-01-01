"""The deploy gate (.github/scripts/choose_deploy_commit.py).

Every auto-deploy workflow runs it to pick the commit to ship. It once failed production deploys
for no reason in the code: it asked GitHub's compare API whether one commit contains another, and
GitHub answered "this diff is temporarily unavailable due to heavy server load" (HTTP 500). These
tests run the real script against a real git repository, with a stand-in for the `gh` CLI, and pin:
ancestry comes from git (no compare call), transient GitHub failures are retried, and anything else
still fails the deploy loudly.
"""

from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
import sys
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCRIPT = _REPO_ROOT / ".github" / "scripts" / "choose_deploy_commit.py"
_CI = "ci-demo.yml"

_HTTP_500 = "gh: Server Error: Sorry, this diff is temporarily unavailable due to heavy server load. (HTTP 500)"

# A stand-in `gh`: records every call to $STUB_LOG and answers call N with entry N of the JSON list
# in $STUB_RESPONSES (the last entry repeats), each {"rc": int, "stdout": str, "stderr": str}.
_STUB_GH = """#!{python}
import json
import os
import subprocess
import sys

hook = os.environ.get("STUB_HOOK")
if hook:
    sys.stdout.write(subprocess.run([hook], capture_output=True, text=True, check=True).stdout)
    sys.exit(0)
with open(os.environ["STUB_LOG"], "a", encoding="utf-8") as log:
    log.write(" ".join(sys.argv[1:]) + "\\n")
with open(os.environ["STUB_LOG"], encoding="utf-8") as log:
    calls = len(log.readlines())
with open(os.environ["STUB_RESPONSES"], encoding="utf-8") as responses:
    answers = json.load(responses)
answer = answers[min(calls, len(answers)) - 1]
sys.stdout.write(answer.get("stdout", ""))
sys.stderr.write(answer.get("stderr", ""))
sys.exit(answer.get("rc", 0))
"""

# A stand-in `git` whose first `fetch` fails like GitHub having a bad moment; everything else is real git.
_STUB_GIT = """#!/usr/bin/env bash
if [ "$1" = fetch ] && [ ! -e "$STUB_FETCH_FAILED" ]; then
  touch "$STUB_FETCH_FAILED"
  echo "fatal: unable to access 'https://github.com/owner/repo/': The requested URL returned error: 503" >&2
  exit 128
fi
exec {git} "$@"
"""


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("choose_deploy_commit", _SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_gate = _load()


def _git(cwd: Path, *args: str) -> str:
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def _commit(repo: Path, name: str) -> str:
    (repo / name).write_text(name, encoding="utf-8")
    _git(repo, "add", name)
    _git(repo, "commit", "-m", name)
    return _git(repo, "rev-parse", "HEAD")


@dataclass
class Gate:
    """One scenario: main's history is `shas` (oldest first), the working clone is a deploy runner's
    checkout, which only has the first two commits, as when newer ones landed while it was queued."""

    work: Path
    seed: Path
    shas: dict[str, str]
    side: str
    log: Path
    output: Path
    sleeps: list[float]
    respond: Callable[[list[dict[str, object]]], None]

    def call(self, head: str, event: str = "workflow_run", flags: tuple[str, ...] = ()) -> int:
        """Run the gate for a CI run of `head` (a name from `shas`, or a raw sha); return its exit code."""
        env = {
            "GITHUB_EVENT_NAME": event,
            "GITHUB_SHA": self.shas["c4"],
            "GITHUB_REPOSITORY": "owner/repo",
            "GITHUB_OUTPUT": str(self.output),
            "HEAD_SHA": self.shas.get(head, head),
        }
        return _gate.main(["choose_deploy_commit.py", _CI, *flags], env)

    def chosen(self) -> str:
        written = [line for line in self.output.read_text(encoding="utf-8").splitlines() if line.startswith("sha=")]
        return written[-1].removeprefix("sha=") if written else ""

    def run(
        self, head: str, listed: list[str], event: str = "workflow_run", flags: tuple[str, ...] = ()
    ) -> tuple[int, str]:
        """`call` when GitHub lists a passed run for each of `listed`."""
        self.respond([{"stdout": "\n".join(self.shas.get(name, name) for name in listed) + "\n"}])
        return self.call(head, event, flags), self.chosen()

    def gh_calls(self) -> list[str]:
        return self.log.read_text(encoding="utf-8").splitlines() if self.log.exists() else []


@pytest.fixture
def gate(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Gate:
    for key, value in {
        "GIT_CONFIG_GLOBAL": "/dev/null",
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_AUTHOR_NAME": "t",
        "GIT_AUTHOR_EMAIL": "t@example.com",
        "GIT_COMMITTER_NAME": "t",
        "GIT_COMMITTER_EMAIL": "t@example.com",
    }.items():
        monkeypatch.setenv(key, value)
    origin, seed, work = tmp_path / "origin.git", tmp_path / "seed", tmp_path / "work"
    subprocess.run(["git", "init", "--bare", "--initial-branch=main", str(origin)], check=True, capture_output=True)
    subprocess.run(["git", "clone", str(origin), str(seed)], check=True, capture_output=True)
    _git(seed, "checkout", "-b", "main")
    shas = {"c1": _commit(seed, "c1"), "c2": _commit(seed, "c2")}
    _git(seed, "push", "origin", "main")
    subprocess.run(["git", "clone", str(origin), str(work)], check=True, capture_output=True)
    # Newer commits land on main after the runner checked out; a side commit never reaches main.
    shas["c3"] = _commit(seed, "c3")
    shas["c4"] = _commit(seed, "c4")
    _git(seed, "push", "origin", "main")
    _git(seed, "checkout", "-b", "side", shas["c1"])
    side = _commit(seed, "side")
    _git(seed, "push", "origin", "side")

    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    (bin_dir / "gh").write_text(_STUB_GH.format(python=sys.executable), encoding="utf-8")
    (bin_dir / "gh").chmod(0o755)
    log, responses, output = tmp_path / "gh.log", tmp_path / "responses.json", tmp_path / "output"
    output.touch()

    def respond(answers: list[dict[str, object]]) -> None:
        responses.write_text(json.dumps(answers), encoding="utf-8")
        log.unlink(missing_ok=True)

    monkeypatch.setenv("PATH", f"{bin_dir}:/usr/bin:/bin:/usr/local/bin:/opt/homebrew/bin")
    monkeypatch.setenv("STUB_LOG", str(log))
    monkeypatch.setenv("STUB_RESPONSES", str(responses))
    monkeypatch.chdir(work)
    sleeps: list[float] = []
    monkeypatch.setattr(_gate.time, "sleep", sleeps.append)
    return Gate(work=work, seed=seed, shas=shas, side=side, log=log, output=output, sleeps=sleeps, respond=respond)


class TestChoosesTheNewestPassedCommitThatContainsTheTestedOne:
    def test_moves_to_a_newer_passed_commit_the_runner_has_not_fetched(self, gate: Gate) -> None:
        code, chosen = gate.run("c2", ["c4", "c3", "c2"])
        assert code == 0
        assert chosen == gate.shas["c4"]

    def test_deploys_the_tested_commit_when_it_is_the_newest(self, gate: Gate) -> None:
        code, chosen = gate.run("c4", ["c4", "c3", "c2"])
        assert code == 0
        assert chosen == gate.shas["c4"]

    def test_ignores_list_order_on_a_rerun(self, gate: Gate) -> None:
        """Re-running an old commit's CI can list it first; the gate must still land on the newest."""
        code, chosen = gate.run("c2", ["c2", "c1", "c4", "c3"])
        assert code == 0
        assert chosen == gate.shas["c4"]

    def test_never_moves_back_to_an_older_commit(self, gate: Gate) -> None:
        code, chosen = gate.run("c3", ["c1", "c2", "c3"])
        assert code == 0
        assert chosen == gate.shas["c3"]

    def test_a_passed_commit_that_does_not_contain_the_tested_one_is_not_chosen(self, gate: Gate) -> None:
        subprocess.run(["git", "fetch", "origin", "side"], check=True, capture_output=True)
        code, chosen = gate.run("c2", [gate.side, "c2"])
        assert code == 0
        assert chosen == gate.shas["c2"]

    def test_a_passed_commit_on_another_branch_is_skipped_even_though_it_contains_the_tested_one(
        self, gate: Gate, capsys: pytest.CaptureFixture[str]
    ) -> None:
        """A full-history checkout holds every branch, so being present (and a descendant) is not
        being on main: the VPS fetches main, so such a commit can't be deployed."""
        subprocess.run(["git", "fetch", "origin", "side"], check=True, capture_output=True)
        code, chosen = gate.run("c1", [gate.side])
        assert code == 0
        assert chosen == gate.shas["c1"]
        assert f"::warning::Skipping {gate.side}: not in main's history." in capsys.readouterr().out

    def test_a_listed_commit_missing_from_mains_history_is_skipped_with_a_warning(
        self, gate: Gate, capsys: pytest.CaptureFixture[str]
    ) -> None:
        code, chosen = gate.run("c2", ["f" * 40, "c3"])
        assert code == 0
        assert chosen == gate.shas["c3"]
        assert f"::warning::Skipping {'f' * 40}" in capsys.readouterr().out

    def test_announces_the_move(self, gate: Gate, capsys: pytest.CaptureFixture[str]) -> None:
        gate.run("c2", ["c3", "c2"])
        assert f"::notice::{gate.shas['c3']} passed CI after {gate.shas['c2']}" in capsys.readouterr().out

    def test_fetches_main_after_listing_so_a_commit_that_lands_meanwhile_is_found(self, gate: Gate, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
        """While GitHub answers the listing, a new commit reaches main and passes CI. A fetch made
        before the listing would not have it, and the gate would deploy the older commit."""
        hook = tmp_path / "hook.sh"
        hook.write_text(
            "#!/usr/bin/env bash\nset -e\n"
            f"git -C {gate.seed} checkout -q main\n"
            f"git -C {gate.seed} commit -q --allow-empty -m late\n"
            f"git -C {gate.seed} push -q origin main\n"
            f"git -C {gate.seed} rev-parse HEAD\n",
            encoding="utf-8",
        )
        hook.chmod(0o755)
        monkeypatch.setenv("STUB_HOOK", str(hook))
        assert gate.call("c2") == 0
        late = _git(gate.seed, "rev-parse", "main")
        assert late not in gate.shas.values()
        assert gate.chosen() == late

    def test_lists_the_apps_ci_runs_on_main(self, gate: Gate) -> None:
        gate.run("c2", ["c2"])
        assert gate.gh_calls() == [
            f"run list --repo owner/repo --workflow {_CI} --branch main --event push --status success"
            " --limit 20 --json headSha --jq .[].headSha"
        ]


class TestNeverAsksGitHubToComputeADiff:
    def test_asks_git_not_the_compare_api(self, gate: Gate) -> None:
        gate.run("c2", ["c4", "c3", "c2"])
        assert not any("compare" in call or call.startswith("api") for call in gate.gh_calls())
        assert "compare/" not in _SCRIPT.read_text(encoding="utf-8")

    def test_a_manual_run_deploys_the_commit_it_started_on_without_calling_github(self, gate: Gate) -> None:
        code, chosen = gate.run("c2", ["c3"], event="workflow_dispatch")
        assert code == 0
        assert chosen == gate.shas["c4"]
        assert gate.gh_calls() == []


class TestManualRunTakesTheNewestPassedCommit:
    """--manual-newest-passed (the phone update and release workflows): a manual run never ships
    main's head untested; it takes the newest commit on main that passed the CI."""

    _FLAG = ("--manual-newest-passed",)

    def test_an_untested_head_is_not_chosen(self, gate: Gate) -> None:
        code, chosen = gate.run("c4", ["c2", "c1"], event="workflow_dispatch", flags=self._FLAG)
        assert code == 0
        assert chosen == gate.shas["c2"]

    def test_the_newest_passed_wins_whatever_the_order(self, gate: Gate) -> None:
        code, chosen = gate.run("c4", ["c1", "c3", "c2"], event="workflow_dispatch", flags=self._FLAG)
        assert code == 0
        assert chosen == gate.shas["c3"]

    def test_a_passed_commit_off_main_is_never_chosen(self, gate: Gate) -> None:
        subprocess.run(["git", "fetch", "origin", "side"], check=True, capture_output=True)
        code, chosen = gate.run("c4", [gate.side, "c1"], event="workflow_dispatch", flags=self._FLAG)
        assert code == 0
        assert chosen == gate.shas["c1"]

    @pytest.mark.parametrize("listed", [[], ["side"]])
    def test_no_passed_commit_on_main_refuses(self, gate: Gate, listed: list[str], capsys: pytest.CaptureFixture[str]) -> None:
        subprocess.run(["git", "fetch", "origin", "side"], check=True, capture_output=True)
        code, chosen = gate.run("c4", [gate.side if n == "side" else n for n in listed], event="workflow_dispatch", flags=self._FLAG)
        assert code == 1
        assert chosen == ""
        assert "::error::" in capsys.readouterr().out

    def test_without_the_flag_a_manual_run_keeps_its_commit(self, gate: Gate) -> None:
        code, chosen = gate.run("c2", ["c2"], event="workflow_dispatch")
        assert (code, chosen) == (0, gate.shas["c4"])

    def test_an_unknown_flag_is_a_usage_error(self) -> None:
        assert _gate.main(["choose_deploy_commit.py", _CI, "--newest"], {}) == 2


class TestRetriesTransientGitHubFailures:
    def test_a_500_then_success_deploys(self, gate: Gate, capsys: pytest.CaptureFixture[str]) -> None:
        listing = gate.shas["c3"] + "\n" + gate.shas["c2"] + "\n"
        gate.respond([{"rc": 1, "stderr": _HTTP_500}, {"stdout": listing}])
        assert gate.call("c2") == 0
        assert gate.chosen() == gate.shas["c3"]
        assert len(gate.gh_calls()) == 2
        assert gate.sleeps == [_gate.RETRY_DELAYS_SECONDS[0]]
        out = capsys.readouterr().out
        assert "::warning::" in out
        assert "HTTP 500" in out, "the status of the failed attempt must stay in the log"
        assert "::error::" not in out

    def test_backs_off_longer_each_time_and_fails_loud_after_the_last_attempt(
        self, gate: Gate, capsys: pytest.CaptureFixture[str]
    ) -> None:
        gate.respond([{"rc": 1, "stderr": _HTTP_500}])
        assert gate.call("c2") == 1
        assert len(gate.gh_calls()) == len(_gate.RETRY_DELAYS_SECONDS) + 1
        assert gate.sleeps == list(_gate.RETRY_DELAYS_SECONDS)
        assert gate.sleeps == sorted(gate.sleeps)
        out = capsys.readouterr().out
        assert f"::error::Could not list successful main runs of {_CI}; not deploying." in out
        assert "HTTP 500" in out
        assert gate.chosen() == "", "a failed gate must not choose a commit"

    def test_a_failed_fetch_of_main_is_retried_too(self, gate: Gate, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
        real_git = shutil.which("git")
        assert real_git is not None
        bin_dir = tmp_path / "bin"
        (bin_dir / "git").write_text(_STUB_GIT.format(git=real_git), encoding="utf-8")
        (bin_dir / "git").chmod(0o755)
        monkeypatch.setenv("STUB_FETCH_FAILED", str(tmp_path / "fetch-failed"))
        code, chosen = gate.run("c2", ["c3", "c2"])
        assert code == 0
        assert chosen == gate.shas["c3"]
        assert gate.sleeps == [_gate.RETRY_DELAYS_SECONDS[0]]

    def test_a_network_error_is_retried(self, gate: Gate) -> None:
        network = 'Get "https://api.github.com/repos/owner/repo/actions/runs": dial tcp: lookup api.github.com: no such host'
        gate.respond([{"rc": 1, "stderr": network}, {"stdout": gate.shas["c2"] + "\n"}])
        assert gate.call("c2") == 0
        assert len(gate.gh_calls()) == 2

    @pytest.mark.parametrize(
        "stderr",
        [
            "gh: Not Found (HTTP 404)",
            "gh: Resource not accessible by integration (HTTP 403)",
            "gh: Bad credentials (HTTP 401)",
            "could not find any workflows named ci-demo.yml",
        ],
    )
    def test_a_client_error_is_not_retried(self, gate: Gate, stderr: str, capsys: pytest.CaptureFixture[str]) -> None:
        gate.respond([{"rc": 1, "stderr": stderr}])
        assert gate.call("c2") == 1
        assert len(gate.gh_calls()) == 1
        assert gate.sleeps == []
        assert f"::error::Could not list successful main runs of {_CI}; not deploying." in capsys.readouterr().out

    @pytest.mark.parametrize(
        ("stderr", "transient"),
        [
            (_HTTP_500, True),
            ("gh: Bad Gateway (HTTP 502)", True),
            ("gh: Service Unavailable (HTTP 503)", True),
            ("fatal: unable to access 'https://github.com/o/r/': The requested URL returned error: 503", True),
            ("fatal: unable to access 'https://github.com/o/r/': Could not resolve host: github.com", True),
            ("error: RPC failed; curl 56 OpenSSL SSL_read: Connection reset by peer", True),
            ("fatal: early EOF", True),
            ("error connecting to api.github.com", True),
            ("fatal: unable to access 'https://github.com/o/r/': Failed to connect to github.com port 443 after 21 ms", True),
            ("fatal: unable to access 'https://github.com/o/r/': Couldn't connect to server", True),
            ("fatal: unable to access 'https://github.com/o/r/': OpenSSL SSL_connect: Connection reset by peer", True),
            ("fatal: unable to access 'https://github.com/o/r/': OpenSSL SSL_read: SSL_ERROR_SYSCALL, errno 54", True),
            ("gh: Too Many Requests (HTTP 429)", True),
            ("gh: You have exceeded a secondary rate limit. Please wait a few minutes before you try again. (HTTP 403)", True),
            ("gh: Not Found (HTTP 404)", False),
            ("gh: Forbidden (HTTP 403)", False),
            ("fatal: unable to access 'https://github.com/o/r/': The requested URL returned error: 403", False),
            ("fatal: couldn't find remote ref main", False),
            ("", False),
        ],
    )
    def test_classifies_what_is_transient(self, stderr: str, transient: bool) -> None:
        assert _gate.is_transient(stderr) is transient


class TestFailsClosed:
    def test_no_successful_run_fails_the_deploy(self, gate: Gate, capsys: pytest.CaptureFixture[str]) -> None:
        code, chosen = gate.run("c2", [])
        assert code == 1
        assert chosen == ""
        assert "::error::No successful main run" in capsys.readouterr().out

    def test_a_failed_fetch_of_main_fails_the_deploy(self, gate: Gate, capsys: pytest.CaptureFixture[str]) -> None:
        _git(gate.work, "remote", "set-url", "origin", str(gate.work / "nowhere"))
        code, chosen = gate.run("c2", ["c3", "c2"])
        assert code == 1
        assert chosen == ""
        assert "::error::Could not fetch main's history" in capsys.readouterr().out

    def test_a_tested_commit_outside_mains_history_fails_the_deploy(self, gate: Gate, capsys: pytest.CaptureFixture[str]) -> None:
        code, chosen = gate.run(gate.side, [gate.side])
        assert code == 1
        assert chosen == ""
        assert f"::error::Commit {gate.side} is not in main's history" in capsys.readouterr().out

    def test_a_tested_commit_on_another_branch_fails_the_deploy(self, gate: Gate, capsys: pytest.CaptureFixture[str]) -> None:
        subprocess.run(["git", "fetch", "origin", "side"], check=True, capture_output=True)
        code, chosen = gate.run(gate.side, [gate.side])
        assert code == 1
        assert chosen == ""
        assert f"::error::Commit {gate.side} is not in main's history" in capsys.readouterr().out

    def test_missing_arguments_is_a_usage_error(self) -> None:
        assert _gate.main(["choose_deploy_commit.py"], {}) == 2
