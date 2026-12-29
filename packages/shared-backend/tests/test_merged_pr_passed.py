"""The one check a push to main runs before a deploy (.github/scripts/merged_pr_passed.py)."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

import merged_pr_passed as gate
import pytest

_SHA, _HEAD, _REPO = "a" * 40, "b" * 40, "o/r"
_RUN_ID, _CI_RUN_ID, _WORKFLOW_ID = 500, 400, 9
_ENV = {"GITHUB_SHA": _SHA, "GITHUB_REPOSITORY": _REPO, "GITHUB_RUN_ID": str(_RUN_ID)}


def _pull(**changes: Any) -> dict[str, Any]:
    return {"number": 7, "merged_at": "2026-12-01T00:00:00Z", "merge_commit_sha": _SHA, "base": {"ref": "main"}, "head": {"sha": _HEAD}, **changes}


def _run(run_id: int, conclusion: str | None, *, app: int = gate.ACTIONS_APP_ID) -> dict[str, Any]:
    return {
        "id": run_id, "name": "ci-gate", "status": "completed" if conclusion else "in_progress", "conclusion": conclusion,
        "app": {"id": app}, "details_url": f"https://github.com/{_REPO}/actions/runs/{_CI_RUN_ID}/job/1",
    }


def _push(run_id: int, conclusion: str | None, *, sha: str = "d" * 40, created_at: str = "2026-12-01T12:00:00Z") -> dict[str, Any]:
    return {"id": run_id, "conclusion": conclusion, "head_sha": sha, "created_at": created_at}


class World:
    def __init__(self) -> None:
        self.pulls: Iterator[list[dict[str, Any]]] = iter([[_pull()]])
        self.gates = [_run(1, "success")]
        self.waits: list[int] = []
        self.pushes = [_push(_RUN_ID, None, sha=_SHA)]
        self.ci_created_at = "2026-12-01T10:00:00Z"
        # What an earlier commit's own pull request looks like.
        self.earlier: dict[str, tuple[list[dict[str, Any]], list[dict[str, Any]]]] = {}

    def get(self, path: str) -> Any:
        if path == f"repos/{_REPO}/commits/{_SHA}/pulls":
            return next(self.pulls, [])
        if path == f"repos/{_REPO}/actions/runs/{_RUN_ID}":
            return {"workflow_id": _WORKFLOW_ID}
        if path == f"repos/{_REPO}/actions/runs/{_CI_RUN_ID}":
            return {"created_at": self.ci_created_at}
        if path == f"repos/{_REPO}/actions/workflows/{_WORKFLOW_ID}/runs?branch=main&event=push&per_page=100":
            return {"workflow_runs": self.pushes}
        for sha, (pulls, gates) in self.earlier.items():
            if path == f"repos/{_REPO}/commits/{sha}/pulls":
                return pulls
            if path.startswith(f"repos/{_REPO}/commits/head-of-{sha}/check-runs?"):
                return {"check_runs": gates}
        assert path.startswith(f"repos/{_REPO}/commits/{_HEAD}/check-runs?check_name=ci-gate")
        return {"check_runs": self.gates}


@pytest.fixture
def world(monkeypatch: pytest.MonkeyPatch) -> World:
    made = World()
    monkeypatch.setattr(gate, "_get", made.get)
    monkeypatch.setattr(gate.time, "sleep", made.waits.append)
    return made


def test_a_merged_pull_request_that_passed_is_accepted(world: World) -> None:
    assert gate.main(_ENV) == 0
    assert world.waits == []


@pytest.mark.parametrize("pull", [
    _pull(merged_at=None),
    _pull(merge_commit_sha="c" * 40),
    _pull(base={"ref": "feature/parent"}),
])
def test_a_commit_no_pull_request_merged_into_main_is_refused(world: World, pull: dict[str, Any], capsys: pytest.CaptureFixture[str]) -> None:
    world.pulls = iter([[pull]] * 9)
    assert gate.main(_ENV) == 1
    assert "was not merged through a pull request" in capsys.readouterr().out
    assert world.waits == list(gate.RETRY_DELAYS_SECONDS)


def test_a_pull_request_github_lists_a_moment_late_is_found(world: World) -> None:
    world.pulls = iter([[], [_pull()]])
    assert gate.main(_ENV) == 0
    assert len(world.waits) == 1


@pytest.mark.parametrize(("gates", "says"), [
    ([_run(1, "failure")], "ci-gate failure"),
    ([_run(1, "failure")], "If that CI failed by chance, re-run it, then this."),
    ([_run(1, None)], "ci-gate in_progress"),
    ([_run(1, None)], "If that CI ends green, re-run this."),
    ([_run(1, "success"), _run(2, "failure")], "ci-gate failure"),
    ([], "without a ci-gate result"),
    ([], "re-running this doesn't change that"),
    ([_run(1, "success", app=1)], "without a ci-gate result"),
])
def test_a_merge_that_went_around_ci_gate_is_refused(
    world: World, gates: list[dict[str, Any]], says: str, capsys: pytest.CaptureFixture[str],
) -> None:
    world.gates = gates
    assert gate.main(_ENV) == 1
    assert says in capsys.readouterr().out


def test_a_rerun_that_went_green_is_accepted(world: World) -> None:
    world.gates = [_run(2, "success"), _run(1, "failure")]
    assert gate.main(_ENV) == 0


class TestAnEarlierRefusedCommit:
    """A deploy ships the whole tree, so what was refused must not ride along with the next green merge."""

    _BAD = "d" * 40

    @pytest.fixture
    def after_a_red_merge(self, world: World) -> World:
        world.pushes = [_push(_RUN_ID, None, sha=_SHA), _push(499, "failure", sha=self._BAD), _push(498, "success")]
        world.earlier[self._BAD] = ([_pull(merge_commit_sha=self._BAD, head={"sha": f"head-of-{self._BAD}"})], [_run(1, "failure")])
        return world

    def test_a_pull_request_tested_before_it_landed_is_refused(
        self, after_a_red_merge: World, capsys: pytest.CaptureFixture[str],
    ) -> None:
        assert gate.main(_ENV) == 1
        said = capsys.readouterr().out
        assert self._BAD in said and "re-running this or that CI doesn't change that" in said

    def test_a_pull_request_tested_after_it_landed_is_accepted(self, after_a_red_merge: World) -> None:
        after_a_red_merge.ci_created_at = "2026-12-01T13:00:00Z"
        assert gate.main(_ENV) == 0

    def test_a_direct_push_counts_too_without_waiting_for_it(self, after_a_red_merge: World) -> None:
        after_a_red_merge.earlier[self._BAD] = ([], [])
        assert gate.main(_ENV) == 1
        assert after_a_red_merge.waits == []

    @pytest.mark.parametrize("conclusion", ["failure", "cancelled", None])
    def test_a_run_that_did_not_finish_well_is_no_refusal_when_its_pull_request_passed(
        self, after_a_red_merge: World, conclusion: str | None,
    ) -> None:
        after_a_red_merge.pushes[1]["conclusion"] = conclusion
        after_a_red_merge.earlier[self._BAD][1][0]["conclusion"] = "success"
        assert gate.main(_ENV) == 0

    def test_github_not_answering_is_reported_as_that(
        self, after_a_red_merge: World, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str],
    ) -> None:
        def get(path: str) -> Any:
            if self._BAD in path:
                raise gate.GateError("Could not read it")
            return after_a_red_merge.get(path)

        monkeypatch.setattr(gate, "_get", get)
        assert gate.main(_ENV) == 1
        out = capsys.readouterr().out
        assert "Could not read it" in out and "didn't pass" not in out

    def test_one_from_before_the_last_success_is_already_settled(self, after_a_red_merge: World) -> None:
        after_a_red_merge.pushes.insert(1, _push(499, "success"))
        after_a_red_merge.pushes[2]["id"] = 497
        assert gate.main(_ENV) == 0

    def test_a_later_push_is_not_this_commits_problem(self, after_a_red_merge: World) -> None:
        after_a_red_merge.pushes[1]["id"] = 501
        assert gate.main(_ENV) == 0
