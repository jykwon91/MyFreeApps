"""Every app shares one MinIO, so an app's key must open its own bucket and no other's."""
from __future__ import annotations

import json
import os
import re
import shlex
import subprocess
import sys
from fnmatch import fnmatchcase
from pathlib import Path
from typing import Any, Final

import pytest
import yaml

from tests.backup_harness import REPO_ROOT, bash_path

APP: Final = "exampleapp"
BUCKET: Final = "exampleapp-uploads"
SHARED_BUCKET: Final = "myfreeapps-shared"
FAKE_DOCKER: Final = Path(__file__).with_name("fake_minio_docker.py")
REQUIRED_BY_MINIO: Final = ("MINIO_ROOT_USER", "MINIO_ROOT_PASSWORD", "MINIO_KMS_SECRET_KEY")
INFRA_SCRIPTS: Final = sorted((REPO_ROOT / "infra").rglob("*.sh"))
# MinIO's own policies. Each covers every bucket.
_BUILT_IN_POLICY: Final = re.compile(
    r"policy\s+(attach|set)\b[^\n]*\b(readwrite|readonly|writeonly|consoleAdmin|diagnostics)\b"
)


class Server:
    """The server's checkout, with one app and a pretend MinIO."""

    def __init__(self, root: Path, *, compose_sets_the_key: bool = False, primary: bool = False) -> None:
        self.repo = root / "repo"
        self.state_file = root / "minio.json"
        app = self.repo / "apps" / APP
        (app / "backend").mkdir(parents=True)
        (self.repo / "infra").mkdir()
        environment = "      MINIO_ACCESS_KEY: ${MINIO_ACCESS_KEY:?}\n" if compose_sets_the_key else ""
        (app / "docker-compose.yml").write_text(f"services:\n  api:\n    environment:\n{environment}")
        (self.repo / "infra" / ".env").write_text("MINIO_ROOT_USER=root\nMINIO_ROOT_PASSWORD=pa$$word\n")
        self.backend_env = app / "backend" / ".env.docker"
        self.compose_env = app / ".env"
        self.backend_env.write_text(f"TRANSPARENCY_PRIMARY={'true' if primary else 'false'}\n")
        self.compose_env.write_text("DB_PASSWORD=kept\n")
        self.key_file = self.compose_env if compose_sets_the_key else self.backend_env
        self.set_env("MINIO_BUCKET", BUCKET)
        self.save(
            root=["root", "pa$$word"], users={}, root_children=[], policies={}, recreated_on=[], log=[],
            app_is_unhealthy=False, fails="", docker_fails="", not_recreated=[],
            containers={
                f"{APP}-api-1": {"image": f"ghcr.io/owner/{APP}-backend:abc123", "key": ""},
                f"{APP}-postgres-1": {"image": "postgres:16", "key": ""},
            },
        )
        shim = root / "shims" / "docker"
        shim.parent.mkdir()
        shim.write_text(f'#!/bin/sh\nexec {shlex.quote(sys.executable)} {shlex.quote(str(FAKE_DOCKER))} "$@"\n')
        shim.chmod(0o755)
        self._path = f"{shim.parent}{os.pathsep}{os.environ['PATH']}"

    def set_env(self, name: str, value: str) -> None:
        self.key_file.write_text(self.key_file.read_text() + f"{name}={value}\n")

    def env(self, name: str) -> str | None:
        found = re.findall(rf"^{name}=(.*)$", self.key_file.read_text(), re.MULTILINE)
        assert len(found) <= 1, f"{name} is set {len(found)} times"
        return found[0] if found else None

    def save(self, **state: Any) -> None:
        self.state_file.write_text(json.dumps(state))

    @property
    def state(self) -> dict[str, Any]:
        return json.loads(self.state_file.read_text())

    def change(self, **state: Any) -> None:
        self.save(**{**self.state, **state})

    @property
    def working_keys(self) -> set[str]:
        return {*self.state["users"], *self.state["root_children"]}

    def add_app(self, name: str, **env: str) -> None:
        file = self.repo / "apps" / name / "backend" / ".env.docker"
        file.parent.mkdir(parents=True)
        file.write_text("".join(f"{key}={value}\n" for key, value in env.items()))

    def with_key(self, key: str, policies: list[str] | None) -> None:
        """The app's current key. ``None`` policies: made under the root login."""
        state = self.state
        if policies is None:
            state["root_children"].append(key)
        else:
            state["users"][key] = policies
        state["containers"][f"{APP}-api-1"]["key"] = key
        self.save(**state)
        self.set_env("MINIO_ACCESS_KEY", key)
        self.set_env("MINIO_SECRET_KEY", "old-secret")

    def run(self, *args: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [bash_path(), str(REPO_ROOT / "infra" / "bootstrap-app-minio.sh"), APP, *args],
            env={
                **os.environ,
                "PATH": self._path,
                "REPO_ROOT": str(self.repo),
                "FAKE_MINIO_STATE": str(self.state_file),
            },
            capture_output=True, text=True, timeout=60,
        )


def _allows(policy: dict[str, Any], action: str, resource: str) -> bool:
    """Whether the policy lets its holder do this. It holds only Allow statements."""
    assert {statement["Effect"] for statement in policy["Statement"]} == {"Allow"}
    return any(
        action in statement["Action"]
        and any(fnmatchcase(f"arn:aws:s3:::{resource}", pattern) for pattern in statement["Resource"])
        for statement in policy["Statement"]
    )


def _policy_of(server: Server, key: str) -> dict[str, Any]:
    assert server.state["users"][key] == [f"app-{APP}"]
    return server.state["policies"][f"app-{APP}"]


def _assert_only_its_own_bucket(policy: dict[str, Any]) -> None:
    for action in ("s3:GetObject", "s3:PutObject", "s3:DeleteObject"):
        assert _allows(policy, action, f"{BUCKET}/a/file.pdf")
        assert not _allows(policy, action, "otherapp-uploads/a/file.pdf")
        # A bucket whose name only starts the same.
        assert not _allows(policy, action, f"{BUCKET}-other/a/file.pdf")
    for action in ("s3:ListBucket", "s3:CreateBucket"):
        assert _allows(policy, action, BUCKET)
        assert not _allows(policy, action, "otherapp-uploads")
    assert not any("*" in action for statement in policy["Statement"] for action in statement["Action"])


def test_a_new_key_opens_only_the_apps_own_bucket(tmp_path: Path) -> None:
    server = Server(tmp_path)

    done = server.run()

    assert done.returncode == 0, done.stderr
    key = server.env("MINIO_ACCESS_KEY")
    assert key is not None
    _assert_only_its_own_bucket(_policy_of(server, key))
    assert server.env("MINIO_BUCKET") == BUCKET
    assert server.state["recreated_on"] == ["abc123"]


@pytest.mark.parametrize("primary", [False, True])
def test_only_the_primary_app_writes_the_shared_figures(tmp_path: Path, primary: bool) -> None:
    server = Server(tmp_path, primary=primary)

    done = server.run()

    assert done.returncode == 0, done.stderr
    policy = _policy_of(server, server.env("MINIO_ACCESS_KEY") or "")
    # Without ListBucket a missing object answers "access denied", not "not found".
    assert _allows(policy, "s3:GetObject", f"{SHARED_BUCKET}/report.json")
    assert _allows(policy, "s3:ListBucket", SHARED_BUCKET)
    assert _allows(policy, "s3:PutObject", f"{SHARED_BUCKET}/report.json") is primary
    assert _allows(policy, "s3:DeleteObject", f"{SHARED_BUCKET}/report.json") is primary


def test_scope_limits_the_key_the_app_already_has(tmp_path: Path) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])

    done = server.run("--scope")

    assert done.returncode == 0, done.stderr
    _assert_only_its_own_bucket(_policy_of(server, "current"))
    assert (server.env("MINIO_ACCESS_KEY"), server.env("MINIO_SECRET_KEY")) == ("current", "old-secret")
    assert server.state["recreated_on"] == []
    log = server.state["log"]
    attached = next(i for i, line in enumerate(log) if f"attach local app-{APP}" in line)
    detached = next(i for i, line in enumerate(log) if "detach local readwrite" in line)
    assert attached < detached, "the app would lose its files between the two"
    # Repeating it is safe.
    assert server.run("--scope").returncode == 0
    assert server.state["users"]["current"] == [f"app-{APP}"]


@pytest.mark.parametrize("key", ["root", "child", "unknown", None])
def test_scope_refuses_a_key_it_cant_limit(tmp_path: Path, key: str | None) -> None:
    server = Server(tmp_path)
    if key == "child":
        server.with_key(key, None)
    elif key is not None:
        server.set_env("MINIO_ACCESS_KEY", key)

    done = server.run("--scope")

    assert done.returncode != 0
    assert "--rotate" in done.stderr
    assert server.state["policies"] == {}


@pytest.mark.parametrize("policies", [["readwrite"], None], ids=["user", "made under root"])
def test_rotate_removes_the_old_key_only_once_the_app_runs_on_the_new_one(
    tmp_path: Path, policies: list[str] | None,
) -> None:
    server = Server(tmp_path)
    server.with_key("current", policies)

    done = server.run("--rotate")

    assert done.returncode == 0, done.stderr
    state = server.state
    key = server.env("MINIO_ACCESS_KEY")
    assert key != "current" and list(state["users"]) == [key] and state["root_children"] == []
    recreated = next(i for i, line in enumerate(state["log"]) if line.startswith("compose"))
    removed = next(i for i, line in enumerate(state["log"]) if re.search(r"(remove|rm) local current", line))
    assert recreated < removed


@pytest.mark.parametrize("policies", [["readwrite"], None], ids=["user", "made under root"])
def test_rotate_run_again_finishes_one_that_stopped(tmp_path: Path, policies: list[str] | None) -> None:
    server = Server(tmp_path)
    server.with_key("current", policies)
    server.change(app_is_unhealthy=True)

    stopped = server.run("--rotate")

    assert stopped.returncode != 0
    assert "--rotate" in stopped.stderr
    new_key = server.env("MINIO_ACCESS_KEY")
    assert server.working_keys == {"current", new_key}
    assert "didn't finish" in server.run("--scope").stderr

    server.change(app_is_unhealthy=False)
    done = server.run("--rotate")

    assert done.returncode == 0, done.stderr
    assert server.env("MINIO_ACCESS_KEY") == new_key
    assert server.working_keys == {new_key}
    assert "didn't finish" not in server.run("--scope").stderr


@pytest.mark.parametrize("step", ["user add", "policy attach"])
def test_a_key_made_by_a_run_that_stopped_early_is_removed_too(tmp_path: Path, step: str) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    server.change(fails=step)
    assert server.run("--rotate").returncode != 0
    assert server.env("MINIO_ACCESS_KEY") == "current"

    server.change(fails="")
    done = server.run("--rotate")

    assert done.returncode == 0, done.stderr
    assert server.working_keys == {server.env("MINIO_ACCESS_KEY")} != {"current"}


def test_rotate_never_removes_the_key_an_operator_went_back_to(tmp_path: Path) -> None:
    """The env file was restored from its .bak after a rotation that stopped."""
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    server.change(app_is_unhealthy=True)
    server.run("--rotate")
    server.key_file.with_name(f"{server.key_file.name}.bak").rename(server.key_file)

    assert server.run("--rotate").returncode != 0
    assert "current" in server.working_keys

    server.change(app_is_unhealthy=False)
    assert server.run("--rotate").returncode == 0
    assert server.working_keys == {server.env("MINIO_ACCESS_KEY")} != {"current"}


@pytest.mark.parametrize("policies", [["readwrite"], None], ids=["user", "made under root"])
@pytest.mark.parametrize("step", ["info local current", "remove local current", "rm local current"])
def test_rotate_doesnt_report_a_key_gone_without_minio_saying_so(
    tmp_path: Path, policies: list[str] | None, step: str,
) -> None:
    server = Server(tmp_path)
    server.with_key("current", policies)
    server.change(app_is_unhealthy=True)
    server.run("--rotate")
    server.change(app_is_unhealthy=False, fails=step)

    done = server.run("--rotate")

    # "remove" is only asked for a user, and "rm" only for a key made under root.
    if done.returncode == 0:
        assert "current" not in server.working_keys
        assert step.startswith("remove" if policies is None else "rm")
        return
    assert "Done" not in done.stdout
    server.change(fails="")
    assert server.run("--rotate").returncode == 0
    assert "current" not in server.working_keys


def test_rotate_recreates_a_worker_when_the_api_is_down(tmp_path: Path) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    containers = server.state["containers"]
    containers[f"{APP}-scheduler-1"] = containers.pop(f"{APP}-api-1")
    server.change(containers=containers)

    done = server.run("--rotate")

    assert done.returncode == 0, done.stderr
    assert server.state["recreated_on"] == ["abc123"]
    assert server.state["containers"][f"{APP}-scheduler-1"]["key"] == server.env("MINIO_ACCESS_KEY")


@pytest.mark.parametrize("name", [f"{APP}-scheduler-1", "otherapp-api-1"])
def test_rotate_keeps_a_key_a_running_container_was_started_with(tmp_path: Path, name: str) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    containers = {**server.state["containers"], name: {"image": "x-backend:1", "key": "current"}}
    server.change(containers=containers, not_recreated=[name])

    done = server.run("--rotate")

    assert done.returncode != 0
    assert name in done.stderr
    assert "current" in server.working_keys


@pytest.mark.parametrize("mode", ["--rotate", "--rollback"])
def test_a_key_another_app_also_uses_is_kept(tmp_path: Path, mode: str) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    server.add_app("otherapp", MINIO_ACCESS_KEY="current")

    done = server.run(mode)

    assert done.returncode != 0
    assert "otherapp" in done.stderr
    assert "current" in server.working_keys


@pytest.mark.parametrize("mode", ["--scope", "--rotate", "--rollback"])
@pytest.mark.parametrize("held_as", ["env file", "MINIO_ACCESS_KEY", "S3_ACCESS_KEY_ID"])
def test_no_mode_takes_a_key_from_another_app(tmp_path: Path, mode: str, held_as: str) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    if held_as == "env file":
        server.add_app("otherapp", MINIO_ACCESS_KEY="current")
    else:
        other = {"image": "x-backend:1", "key": "current", "key_name": held_as}
        server.change(containers={**server.state["containers"], "otherapp-api-1": other})

    done = server.run(mode)

    assert done.returncode != 0
    assert "otherapp" in done.stderr
    assert server.state["users"]["current"] == ["readwrite"]


@pytest.mark.parametrize("key", ["a+b", "a(b", "a.b"])
def test_a_key_is_compared_literally(tmp_path: Path, key: str) -> None:
    server = Server(tmp_path)
    server.with_key(key, ["readwrite"])
    server.change(not_recreated=[f"{APP}-api-1"])

    assert server.run("--rotate").returncode != 0
    assert key in server.working_keys


@pytest.mark.parametrize("question", [r"ps -q$", r"inspect --format \{\{\$from"])
def test_no_answer_from_docker_isnt_no_container(tmp_path: Path, question: str) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    server.change(docker_fails=question)

    assert server.run("--rotate").returncode != 0
    assert "current" in server.working_keys

    server.change(docker_fails="")
    assert server.run("--rotate").returncode == 0
    assert server.working_keys == {server.env("MINIO_ACCESS_KEY")} != {"current"}


def test_rollback_cleans_up_a_first_run_that_stopped(tmp_path: Path) -> None:
    server = Server(tmp_path)
    # It has no key either. That isn't a key the two share.
    server.add_app("otherapp", MINIO_BUCKET="otherapp-uploads")
    server.change(fails="policy attach")
    assert server.run().returncode != 0
    assert server.working_keys != set()
    server.change(fails="")

    done = server.run("--rollback")

    assert done.returncode == 0, done.stderr
    assert server.working_keys == set()


def test_rollback_removes_the_keys_of_a_rotation_that_stopped(tmp_path: Path) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    server.change(app_is_unhealthy=True)
    server.run("--rotate")

    done = server.run("--rollback")

    assert done.returncode == 0, done.stderr
    assert server.working_keys == set()
    assert server.env("MINIO_ACCESS_KEY") is None


@pytest.mark.parametrize("mode", ["--scope", "--rotate"])
@pytest.mark.parametrize("bucket", ["*", "exampleapp-*", SHARED_BUCKET, "otherapp-uploads"])
def test_it_refuses_a_bucket_that_isnt_the_apps_own(tmp_path: Path, mode: str, bucket: str) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    server.add_app("otherapp", MINIO_BUCKET="otherapp-uploads")
    server.key_file.write_text(server.key_file.read_text().replace(f"={BUCKET}\n", f"={bucket}\n"))

    done = server.run(mode)

    assert done.returncode != 0
    assert server.state["policies"] == {}
    assert server.env("MINIO_ACCESS_KEY") == "current"


def test_another_apps_bucket_isnt_accepted_as_the_shared_one(tmp_path: Path) -> None:
    server = Server(tmp_path)
    server.with_key("current", ["readwrite"])
    server.add_app("otherapp", MINIO_BUCKET="otherapp-uploads")
    server.set_env("TRANSPARENCY_SHARED_BUCKET", "otherapp-uploads")

    assert server.run("--scope").returncode != 0
    assert server.state["policies"] == {}


@pytest.mark.parametrize("mode", ["--scope", "--rotate"])
@pytest.mark.parametrize("name", ["MINIO_BUCKET", "MINIO_ACCESS_KEY"])
def test_it_refuses_a_value_with_a_comment_after_it(tmp_path: Path, mode: str, name: str) -> None:
    """Compose drops the comment, so the app runs on a value this script would misread."""
    server = Server(tmp_path, compose_sets_the_key=True)
    server.with_key("current", ["readwrite"])
    text = server.key_file.read_text()
    server.key_file.write_text(re.sub(rf"^({name}=.*)$", r"\1   # note", text, flags=re.MULTILINE))
    before = server.key_file.read_text()

    done = server.run(mode)

    assert done.returncode != 0
    assert server.key_file.read_text() == before
    assert server.state["users"] == {"current": ["readwrite"]}


def test_the_key_goes_where_the_containers_read_it(tmp_path: Path) -> None:
    """Compose's ``environment:`` is filled from .env and beats backend/.env.docker."""
    server = Server(tmp_path, compose_sets_the_key=True)
    server.compose_env.chmod(0o640)

    done = server.run()

    assert done.returncode == 0, done.stderr
    assert server.env("MINIO_ACCESS_KEY") in server.state["users"]
    assert "MINIO_ACCESS_KEY" not in server.backend_env.read_text()
    assert "DB_PASSWORD=kept" in server.compose_env.read_text()
    for env_file in (server.compose_env, server.compose_env.with_name(".env.bak")):
        assert env_file.stat().st_mode & 0o777 == 0o640, "whoever deploys must still be able to read it"


def test_the_service_name_is_the_shared_minio_too(tmp_path: Path) -> None:
    server = Server(tmp_path)
    server.set_env("MINIO_ENDPOINT", "minio:9000")

    done = server.run()

    assert done.returncode == 0, done.stderr


@pytest.mark.parametrize(
    ("name", "value"),
    [("MINIO_BUCKET", ""), ("MINIO_ENDPOINT", "https://account.r2.cloudflarestorage.com")],
    ids=["no bucket named", "files kept elsewhere"],
)
def test_it_refuses_an_app_it_would_cut_off_from_its_files(tmp_path: Path, name: str, value: str) -> None:
    server = Server(tmp_path)
    server.key_file.write_text(re.sub(rf"^{name}=.*\n", "", server.key_file.read_text(), flags=re.MULTILINE))
    server.set_env(name, value)
    before = server.key_file.read_text()

    done = server.run()

    assert done.returncode != 0
    assert server.key_file.read_text() == before
    assert server.state["users"] == {}


@pytest.mark.parametrize("script", INFRA_SCRIPTS, ids=lambda path: path.name)
def test_no_script_gives_a_key_every_bucket(script: Path) -> None:
    joined = script.read_text(encoding="utf-8").replace("\\\n", " ")

    assert not _BUILT_IN_POLICY.search(joined)


@pytest.mark.parametrize(
    "compose",
    [
        REPO_ROOT / "infra" / "templates" / "docker-compose.yml.j2",
        *sorted((REPO_ROOT / "apps").glob("*/docker-compose.yml")),
    ],
    ids=lambda path: path.parent.name,
)
def test_no_app_falls_back_to_the_root_login(compose: Path) -> None:
    assert "MINIO_ROOT" not in compose.read_text(encoding="utf-8")


@pytest.mark.parametrize(
    "example",
    sorted([*(REPO_ROOT / "apps").glob("*/.env*example"), *(REPO_ROOT / "apps").glob("*/backend/.env*example")]),
    ids=lambda path: str(path.relative_to(REPO_ROOT / "apps")),
)
def test_no_app_is_told_to_hold_the_root_login(example: Path) -> None:
    text = example.read_text(encoding="utf-8")

    assert "MINIO_ROOT" not in text
    assert "MINIO_KMS" not in text


def test_the_shared_minio_never_starts_on_known_credentials() -> None:
    compose = (REPO_ROOT / "infra" / "docker-compose.yml").read_text(encoding="utf-8")

    for name in REQUIRED_BY_MINIO:
        assert re.search(rf"^ +{name}: \$\{{{name}:\?[^}}]+\}}$", compose, re.MULTILINE), name


def test_every_workflow_that_starts_the_shared_minio_gives_it_credentials() -> None:
    starting = [
        step
        for path in sorted((REPO_ROOT / ".github" / "workflows").glob("*.yml"))
        for job in yaml.safe_load(path.read_text(encoding="utf-8")).get("jobs", {}).values()
        for step in job.get("steps", [])
        if "infra/docker-compose.yml up" in step.get("run", "")
    ]

    assert starting, "no workflow starts it any more: delete this test"
    for step in starting:
        given = {*step.get("env", {}), *re.findall(r"^export (\w+)$", step["run"], re.MULTILINE)}
        assert given >= set(REQUIRED_BY_MINIO), step["name"]
