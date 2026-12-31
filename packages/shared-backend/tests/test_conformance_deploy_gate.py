"""Conformance: deploys run only after main's CI passed, from the commit CI tested, and never for phone-only changes."""
from __future__ import annotations

import re
from pathlib import Path

import pytest
import yaml

from tests.conformance_support import _ALL_APPS, _RELEASE_APPS, _REPO_ROOT, _WORKFLOW_FILES, _read


# Apps that have intentionally opted OUT of push-triggered automated deploys.
# Their deploy workflow renders ONLY a `workflow_dispatch:` trigger (manual
# "Run workflow" button) — no `push: branches: [main]` block — driven by
# `automated_deploy: false` in apps/<slug>/app.yaml. The template defaults a
# missing key to enabled, so every other app keeps auto-deploying. The tests
# below enforce the opt-out in BOTH directions: a no-auto-deploy app must have
# no push trigger AND must carry the flag in app.yaml, and every other app must
# keep its push trigger.
#
# - mypizzatracker: paused until it is converted to a mobile app.
# - myfoodlog: not on the server yet (env not seeded, DNS, host Caddy block and backups still to do).
_NO_AUTO_DEPLOY = {"mypizzatracker", "myfoodlog"}


_REMOTE_USES = re.compile(r"^\s*(?:-\s+)?uses:\s*(?P<ref>[^\s#]+)(?P<rest>.*)$", re.MULTILINE)
_PINNED_REF = re.compile(r"^[\w.-]+/[\w./-]+@[0-9a-f]{40}$")


class TestWorkflowActionsArePinned:
    """A tag can be moved to other code; only a full commit SHA can't. The comment names the version."""

    @pytest.mark.parametrize("path", _WORKFLOW_FILES, ids=lambda p: p.name)
    def test_every_remote_action_is_sha_pinned(self, path: Path) -> None:
        unpinned = [
            match.group("ref")
            for match in _REMOTE_USES.finditer(path.read_text(encoding="utf-8"))
            if not match.group("ref").startswith("./")
            and not (_PINNED_REF.match(match.group("ref")) and match.group("rest").strip().startswith("#"))
        ]
        assert unpinned == [], f"{path.name}: pin each action to a commit SHA with a `# <version>` comment."


def _workflow(name: str) -> dict:
    """Parse .github/workflows/<name>.yml. YAML 1.1 reads the bare key `on` as
    the boolean True, so it is put back under "on"."""
    data = yaml.safe_load(_read(".github", "workflows", f"{name}.yml"))
    data["on"] = data.pop(True)
    return data


_AUTO_DEPLOY_APPS = sorted(set(_ALL_APPS) - _NO_AUTO_DEPLOY)
# Every production deploy that runs on its own: each auto-deploy app plus the
# static landing page. Maps the deploy workflow to the CI workflow it waits on.
_AUTO_DEPLOYS = {f"deploy-{app}": f"ci-{app}" for app in _AUTO_DEPLOY_APPS} | {"deploy-landing": "ci-landing"}
# The CI workflows whose push run starts something: a deploy, or a phone app's over-the-air update.
_FOLLOWED_CIS = sorted({*_AUTO_DEPLOYS.values(), *(f"ci-mobile-{app}" for app in _RELEASE_APPS)})
_ALL_DEPLOYS = sorted({f"deploy-{app}" for app in _ALL_APPS} | {"deploy-landing"})
# A manual run deploys only from main: the VPS fetches main, so another branch's commit would fail
# there only AFTER its images (and :latest) were pushed.
_MANUAL_FROM_MAIN = "github.ref == 'refs/heads/main'"
_MAIN_CI_PASSED = (
    f"(github.event_name == 'workflow_dispatch' && {_MANUAL_FROM_MAIN}) || "
    "(github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push')"
)
_CHOSEN = "${{ steps.gate.outputs.sha }}"


def _deploy_job(deploy: str) -> dict:
    return _workflow(deploy)["jobs"]["deploy"]


def _ssh_step(deploy: str) -> dict:
    return next(step for step in _deploy_job(deploy)["steps"] if step.get("uses", "").startswith("appleboy/ssh-action@"))


def _code_lines(text: str) -> list[str]:
    return [line for line in text.splitlines() if not line.lstrip().startswith("#")]


class TestDeployRunsOnlyAfterMainCiPasses:
    """The tests run on the pull request; the CI run on main only checks that the
    merged pull request passed them (merged_pr_passed.py). Production may deploy
    a commit only after that run passed, and must deploy exactly such a commit.
    Two PRs that pass alone and break together are nightly.yml's to find."""

    @pytest.mark.parametrize("ci", _FOLLOWED_CIS)
    def test_a_push_to_main_runs_only_the_merged_pr_check(self, ci: str) -> None:
        """Every other job would test the same change twice; without this one, a push nobody tested deploys."""
        jobs = dict(_workflow(ci)["jobs"])
        check = jobs.pop("merged-pr-passed")
        assert check["uses"] == "./.github/workflows/_merged-pr-passed.yml"
        assert check["if"] == "${{ github.event_name == 'push' }}"
        for job_id, job in jobs.items():
            assert "github.event_name != 'push'" in str(job.get("if")), f"{ci}.yml: {job_id} also runs on a push to main."

    def test_only_a_ci_something_follows_runs_on_a_push(self) -> None:
        pushed = {
            path.stem
            for path in (_REPO_ROOT / ".github" / "workflows").glob("*.yml")
            if {"push", "workflow_call"} <= set(_workflow(path.stem)["on"] or {})
        }
        # Pull-request alerts are compared with main's scan, so CodeQL still scans every push.
        assert pushed == {*_FOLLOWED_CIS, "codeql"}

    @pytest.mark.parametrize(("deploy", "ci"), sorted(_AUTO_DEPLOYS.items()))
    def test_deploy_waits_for_the_apps_ci_on_main(self, deploy: str, ci: str) -> None:
        triggers = _workflow(deploy)["on"]
        assert set(triggers) == {"workflow_dispatch", "workflow_run"}, (
            f"{deploy}.yml must auto-deploy only on workflow_run of {ci}.yml (plus the manual "
            f"button), never on push. Got {sorted(triggers)}."
        )
        assert triggers["workflow_run"] == {
            "workflows": [_workflow(ci)["name"]],
            "types": ["completed"],
            "branches": ["main"],
        }, f"{deploy}.yml must run when {ci}.yml completes on main; workflow_run matches it by its `name:`."

    @pytest.mark.parametrize("deploy", sorted(_AUTO_DEPLOYS))
    def test_deploy_job_needs_a_successful_push_run(self, deploy: str) -> None:
        assert _deploy_job(deploy).get("if") == _MAIN_CI_PASSED, (
            f"{deploy}.yml's deploy job must run only for the manual button or a successful CI "
            f"run for a push to main — workflow_run also fires on failed runs and on PR runs."
        )

    @pytest.mark.parametrize("deploy", _ALL_DEPLOYS)
    def test_concurrency_is_on_the_job(self, deploy: str) -> None:
        """Workflow-level concurrency is taken before the job's `if:` runs, so a run
        from a failed CI run would cancel a pending real deploy and then skip itself."""
        assert "concurrency" not in _workflow(deploy), f"{deploy}.yml must not set workflow-level concurrency."
        assert _deploy_job(deploy).get("concurrency") == {
            "group": deploy,
            "cancel-in-progress": False,
        }, f"{deploy}.yml's deploy job must hold the `{deploy}` concurrency group without cancelling."

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_everything_builds_and_ships_the_chosen_commit(self, app: str) -> None:
        """Under workflow_run, github.sha is main's current head, which may be newer
        and untested. Every step must use the one commit the gate chose."""
        deploy = f"deploy-{app}"
        wf = _workflow(deploy)
        assert "env" not in wf, f"{deploy}.yml: the gate step's output is the only definition of the commit."
        steps = _deploy_job(deploy)["steps"]
        gate_at = next(i for i, step in enumerate(steps) if step.get("id") == "gate")
        assert all(step.get("uses", "").startswith("actions/checkout@") for step in steps[:gate_at]), (
            f"{deploy}.yml must choose the commit before anything but the checkout that gives the gate its history."
        )
        for step in steps[gate_at + 1 :]:
            if step.get("uses", "").startswith("actions/checkout@"):
                assert step.get("with", {}).get("ref") == _CHOSEN, f"{deploy}.yml must check out the chosen commit."
        assert any(step.get("uses", "").startswith("actions/checkout@") for step in steps[gate_at + 1 :])
        code = "\n".join(_code_lines(_read(".github", "workflows", f"{deploy}.yml")))
        assert "github.sha" not in code, f"{deploy}.yml uses github.sha; use {_CHOSEN}."
        for image in ("backend", "caddy"):
            assert f"myfreeapps-{app}-{image}:{_CHOSEN}" in code
        assert f"GIT_COMMIT={_CHOSEN}" in code
        assert _ssh_step(deploy)["env"]["IMAGE_TAG"] == _CHOSEN

    @pytest.mark.parametrize("deploy", _ALL_DEPLOYS)
    def test_vps_gets_the_chosen_commit(self, deploy: str) -> None:
        ssh = _ssh_step(deploy)
        assert ssh["env"]["DEPLOY_SHA"] == _CHOSEN, f"{deploy}.yml must pass the chosen commit to the box."
        assert "DEPLOY_SHA" in ssh["with"]["envs"].split(","), f"{deploy}.yml must forward DEPLOY_SHA via envs."

    def test_landing_chooses_its_commit_like_the_apps(self) -> None:
        app = _AUTO_DEPLOY_APPS[0]
        app_steps, landing_steps = _deploy_job(f"deploy-{app}")["steps"], _deploy_job("deploy-landing")["steps"]
        assert landing_steps[0] == app_steps[0]
        assert landing_steps[1]["env"] == app_steps[1]["env"]
        assert landing_steps[1]["run"] == app_steps[1]["run"].replace(f"ci-{app}.yml", "ci-landing.yml")
        assert _deploy_job("deploy-landing")["permissions"] == {"contents": "read", "actions": "read"}

    @pytest.mark.parametrize("deploy", sorted(_AUTO_DEPLOYS))
    def test_gate_runs_the_one_shared_script_on_full_history(self, deploy: str) -> None:
        """The choice is made by .github/scripts/choose_deploy_commit.py (tested in
        test_choose_deploy_commit.py) from a checkout with full history, so ancestry
        comes from git. No workflow carries its own copy of the logic."""
        steps = _deploy_job(deploy)["steps"]
        history, gate = steps[0], steps[1]
        assert history["uses"].startswith("actions/checkout@")
        assert history["with"] == {"fetch-depth": 0, "filter": "blob:none"}, (
            f"{deploy}.yml: the gate needs full history (commits only, no blobs) and the default ref."
        )
        assert gate["id"] == "gate"
        assert gate["run"] == f"python3 .github/scripts/choose_deploy_commit.py {_AUTO_DEPLOYS[deploy]}.yml"
        assert gate["env"] == {
            "GH_TOKEN": "${{ github.token }}",
            "HEAD_SHA": "${{ github.event.workflow_run.head_sha }}",
        }

    @pytest.mark.parametrize("app", sorted(_NO_AUTO_DEPLOY))
    def test_manual_only_gate_just_uses_the_commit_it_started_on(self, app: str) -> None:
        steps = _deploy_job(f"deploy-{app}")["steps"]
        assert steps[0]["id"] == "gate"
        assert steps[0]["run"] == 'echo "sha=$GITHUB_SHA" >> "$GITHUB_OUTPUT"'

    def test_no_workflow_asks_githubs_compare_api(self) -> None:
        """The compare endpoint computes a diff, which GitHub refuses with an HTTP 500 under load
        ("this diff is temporarily unavailable") and failed two production deploys. Ask git."""
        offenders = [name for name, commands in _all_workflow_commands().items() if "/compare/" in commands]
        assert not offenders, f"{offenders} call the compare API; use git merge-base --is-ancestor on a full-history checkout."

    @pytest.mark.parametrize("app", sorted(_NO_AUTO_DEPLOY))
    def test_manual_only_app_has_no_auto_trigger(self, app: str) -> None:
        wf = _workflow(f"deploy-{app}")
        assert set(wf["on"]) == {"workflow_dispatch"}
        assert wf["jobs"]["deploy"]["if"] == _MANUAL_FROM_MAIN
        assert "actions" not in wf["jobs"]["deploy"]["permissions"]

# A git command that changes the files of the checkout it runs in.
_MOVES_THE_CHECKOUT = re.compile(r"\bgit\s+(pull|merge|checkout|switch|reset|rebase|restore|stash|clean)(?=\s|$)")


def _server_script(workflow: str, job: str = "deploy") -> list[str]:
    """The code lines (comments dropped, stripped) of a job's SSH script."""
    steps = _workflow(workflow)["jobs"][job]["steps"]
    ssh = next(step for step in steps if step.get("uses", "").startswith("appleboy/ssh-action@"))
    return [line.strip() for line in _code_lines(ssh["with"]["script"])]


def _all_workflow_commands() -> dict[str, str]:
    """Every shell body run by any workflow — `run:` steps and SSH `script:`s —
    keyed by workflow file name, comments dropped."""
    commands: dict[str, str] = {}
    for path in sorted((_REPO_ROOT / ".github" / "workflows").glob("*.yml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
        bodies = []
        for job in (data.get("jobs") or {}).values():
            for step in job.get("steps") or []:
                bodies.append(step.get("run") or "")
                bodies.append((step.get("with") or {}).get("script") or "")
        commands[path.name] = "\n".join(_code_lines("\n".join(bodies)))
    return commands


class TestServerUsesOnlyItsOwnCommit:
    """All apps share one checkout on the VPS. Each deploy must use only files
    from the commit its own checks passed, so only deploy-landing.yml moves that
    checkout's files (host Caddy serves the landing page and the host Caddyfile
    from them). App deploys and seed-env.yml read their files out of git at
    their own commit."""

    @pytest.mark.parametrize("workflow", [*_ALL_DEPLOYS, "seed-env"])
    def test_never_git_pull_on_the_box(self, workflow: str) -> None:
        job = "seed" if workflow == "seed-env" else "deploy"
        script = _server_script(workflow, job)
        assert not any(re.search(r"\bgit\s+pull(?=\s|$)", line) for line in script), (
            f"{workflow}.yml must never `git pull` on the box: main's head may not have passed CI."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_app_deploy_reads_its_compose_file_from_deploy_sha(self, app: str) -> None:
        script = _server_script(f"deploy-{app}")
        fetch = "git fetch origin main"
        show = f'git show "$DEPLOY_SHA:apps/{app}/docker-compose.yml" > "$DEPLOY_DIR/docker-compose.yml"'
        assert fetch in script and show in script and script.index(fetch) < script.index(show), (
            f"deploy-{app}.yml must `{fetch}` then `{show}`."
        )
        assert not any(_MOVES_THE_CHECKOUT.search(line) for line in script), (
            f"deploy-{app}.yml must not move the shared checkout; only deploy-landing.yml does."
        )

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_every_compose_call_uses_the_deploy_sha_file(self, app: str) -> None:
        """One wrapper runs compose with the DEPLOY_SHA file, keeping the app's
        checkout directory as the project directory (project name, .env and
        env_file backend/.env.docker resolve there)."""
        script = _server_script(f"deploy-{app}")
        wrapper = (
            f'docker compose --project-directory /srv/myfreeapps/apps/{app} '
            f'-f "$DEPLOY_DIR/docker-compose.yml" "$@"'
        )
        compose_lines = [line for line in script if "docker compose" in line]
        assert compose_lines == [wrapper], (
            f"deploy-{app}.yml must run compose only through app_compose ({wrapper}); got {compose_lines}"
        )
        assert sum("app_compose" in line for line in script) > 1
        assert not any(f"apps/{app}/docker-compose.yml" in line for line in script if "git show" not in line), (
            f"deploy-{app}.yml reads apps/{app}/docker-compose.yml from the checkout, not DEPLOY_SHA."
        )

    def test_landing_fast_forwards_the_checkout_to_its_commit(self) -> None:
        script = _server_script("deploy-landing")
        fetch, merge = "git fetch origin main", 'git merge --ff-only "$DEPLOY_SHA"'
        assert fetch in script and merge in script and script.index(fetch) < script.index(merge), (
            f"deploy-landing.yml must `{fetch}` then `{merge}`: a fast-forward never moves back."
        )

    def test_only_landing_syncs_the_host_caddyfile(self) -> None:
        syncing = sorted(
            name for name, commands in _all_workflow_commands().items()
            if "sync-host-caddyfile" in commands or "/etc/caddy" in commands
        )
        assert syncing == ["deploy-landing.yml"], (
            "Only deploy-landing.yml may sync the host Caddyfile: it is the one deploy whose "
            f"commit passed Landing CI, which tests infra/Caddyfile. Syncing: {syncing}"
        )

    def test_only_landing_moves_the_checkout(self) -> None:
        moving = sorted(
            name for name, commands in _all_workflow_commands().items()
            if "/srv/myfreeapps" in commands and _MOVES_THE_CHECKOUT.search(commands)
        )
        assert moving == ["deploy-landing.yml"], f"Only deploy-landing.yml may move the VPS checkout: {moving}"

    def test_seed_env_reads_the_seeder_from_its_own_commit(self) -> None:
        job = _workflow("seed-env")["jobs"]["seed"]
        assert job.get("if") == _MANUAL_FROM_MAIN, "seed-env.yml must run only from main: the VPS fetches main."
        ssh = next(step for step in job["steps"] if step.get("uses", "").startswith("appleboy/ssh-action@"))
        assert ssh["env"]["SEED_SHA"] == "${{ github.sha }}"
        assert "SEED_SHA" in ssh["with"]["envs"].split(",")
        script = _server_script("seed-env", "seed")
        assert 'git archive -o "$SEED_DIR/seed.tar" "$SEED_SHA" \\' in script
        assert not any(_MOVES_THE_CHECKOUT.search(line) for line in script), (
            "seed-env.yml must not move the shared checkout; only deploy-landing.yml does."
        )
        runs = [line for line in script if "python3 -m platform_shared.infra.seed_env" in line]
        assert runs and all(line.startswith('PYTHONPATH="$SEED_DIR/packages/shared-backend" ') for line in runs), (
            "seed-env.yml must run the seeder extracted from SEED_SHA, not the checkout's copy."
        )
        roots = '--repo-root "$SEED_DIR" --env-root /srv/myfreeapps \\'
        assert script.count(roots) == len(runs), (
            "Every seeder run must read templates from SEED_DIR and write env files into the checkout."
        )


class TestMobileOnlyChangesDontDeployWeb:
    """A change that only touches a mobile app can't alter the web bundle or API
    image, so it must not trigger a production deploy. Deploys follow the app's
    CI on main, so that CI's push filter is what has to skip mobile."""

    @pytest.mark.parametrize("app", _AUTO_DEPLOY_APPS)
    def test_ci_push_paths_exclude_mobile(self, app: str) -> None:
        paths = _workflow(f"ci-{app}")["on"]["push"]["paths"]
        for included, excluded in ((f"apps/{app}/**", f"!apps/{app}/mobile/**"), ("packages/**", "!packages/shared-mobile/**")):
            assert excluded in paths and paths.index(included) < paths.index(excluded), (
                f"ci-{app}.yml push paths must list {excluded} after {included}: a successful push run "
                f"deploys {app}, and a mobile-only change must not."
            )

    def test_landing_ci_covers_everything_its_deploy_ships(self) -> None:
        paths = _workflow("ci-landing")["on"]["push"]["paths"]
        shipped_paths = (
            "sites/landing/**",
            "infra/Caddyfile",
            "infra/sync-host-caddyfile.sh",
            "infra/logging/**",
            ".github/workflows/deploy-landing.yml",
        )
        for shipped in shipped_paths:
            assert shipped in paths, f"ci-landing.yml push paths must include {shipped}, or a change to it never deploys."


class TestAutomatedDeployExclusion:
    """`automated_deploy: false` in app.yaml must drop the auto-deploy trigger
    from the rendered deploy workflow, leaving only the manual workflow_dispatch.

    Same shape as TestPostDeployCommands: a reviewed opt-out set enforced in
    both directions so neither (a) an excluded app silently regains an auto
    trigger nor (b) a normal app silently loses one can slip through review.
    """

    @pytest.mark.parametrize("app", sorted(_NO_AUTO_DEPLOY))
    def test_excluded_app_is_manual_dispatch_only(self, app: str) -> None:
        assert set(_workflow(f"deploy-{app}")["on"]) == {"workflow_dispatch"}, (
            f"deploy-{app}.yml must have only the manual `workflow_dispatch:` trigger because "
            f"{app} is in _NO_AUTO_DEPLOY. Set `automated_deploy: false` in apps/{app}/app.yaml "
            f"and re-render. To RE-ENABLE auto-deploy, set `automated_deploy: true` (or remove "
            f"the key), re-render, and drop {app} from _NO_AUTO_DEPLOY."
        )
        ay = _read("apps", app, "app.yaml")
        assert "automated_deploy: false" in ay, (
            f"apps/{app}/app.yaml must declare `automated_deploy: false` — it is "
            f"the source of truth the template gates the auto-deploy trigger on. To "
            f"re-enable auto-deploy, set it to true (or remove the key), "
            f"re-render, and drop {app} from _NO_AUTO_DEPLOY."
        )

    @pytest.mark.parametrize("app", _AUTO_DEPLOY_APPS)
    def test_normal_app_keeps_auto_deploy(self, app: str) -> None:
        assert set(_workflow(f"deploy-{app}")["on"]) == {"workflow_dispatch", "workflow_run"}, (
            f"deploy-{app}.yml lost its auto-deploy (workflow_run) trigger or its manual "
            f"`workflow_dispatch:` button, but {app} is not in _NO_AUTO_DEPLOY. If this app "
            f"should stop auto-deploying, add it to _NO_AUTO_DEPLOY and set "
            f"`automated_deploy: false` in apps/{app}/app.yaml; otherwise set "
            f"`automated_deploy: true` (or remove the key) and re-render."
        )
