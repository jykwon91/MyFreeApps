"""Host ports held by stacks outside the monorepo stay off limits to every app."""

from __future__ import annotations

from pathlib import Path

import yaml
from platform_shared.infra.used_ports import EXTERNAL_HOST_PORTS, ports_in_use

_REPO_ROOT = Path(__file__).resolve().parents[3]


def test_external_host_ports_are_reported_as_in_use() -> None:
    used = ports_in_use(_REPO_ROOT)
    for port, owner in EXTERNAL_HOST_PORTS.items():
        assert owner in used[port]


def test_no_app_takes_a_port_an_outside_stack_holds() -> None:
    clashes = []
    for app_yaml in sorted((_REPO_ROOT / "apps").glob("*/app.yaml")):
        data = yaml.safe_load(app_yaml.read_text(encoding="utf-8")) or {}
        for key in ("api_port", "caddy_host_port"):
            if data.get(key) in EXTERNAL_HOST_PORTS:
                clashes.append(f"{app_yaml.parent.name} {key}={data[key]}")
    assert clashes == []
