"""A stand-in for ``docker`` on the server, for infra/bootstrap-app-minio.sh.

Keeps MinIO's users and policies in the JSON file named by ``FAKE_MINIO_STATE`` and
appends what it was asked to do to its ``log``. Refuses a command it doesn't know, so a
script that starts using another one has to teach it here.
"""
import json
import os
import sys
from pathlib import Path
from typing import Any


def _user_info(state: dict[str, Any], key: str) -> int:
    if key not in state["users"]:
        return 1
    print(json.dumps(
        {"status": "success", "accessKey": key, "policyName": ",".join(state["users"][key])},
        separators=(",", ":"),
    ))
    return 0


def _mc(state: dict[str, Any], args: list[str]) -> int:
    match [arg for arg in args if arg != "--json"]:
        case ["alias", "set", "local", _, user, password]:
            return 0 if [user, password] == state["root"] else 1
        case ["admin", "user", "info", "local", key]:
            return _user_info(state, key)
        case ["admin", "user", "add", "local", key, _]:
            state["users"][key] = []
        case ["admin", "user", "remove", "local", key]:
            del state["users"][key]
        case ["admin", "user", "svcacct", "info", "local", key]:
            return 0 if key in state["root_children"] else 1
        case ["admin", "user", "svcacct", "rm", "local", key]:
            state["root_children"].remove(key)
        case ["admin", "policy", "create", "local", name, "/dev/stdin"]:
            state["policies"][name] = json.load(sys.stdin)
        case ["admin", "policy", "attach", "local", name, "--user", key]:
            state["users"][key].append(name)
        case ["admin", "policy", "detach", "local", name, "--user", key]:
            state["users"][key].remove(name)
        case _:
            sys.exit(f"fake mc: unknown command {args}")
    return 0


def _docker(state: dict[str, Any], args: list[str]) -> int:
    match args:
        case ["ps", "--format", "{{.Names}}"]:
            print("myfreeapps-minio")
        case ["ps", "-q", *_]:
            print("api-container-id")
        case ["inspect", "--format", "{{.Config.Image}}", "api-container-id"]:
            print("ghcr.io/owner/app-backend:abc123")
        case ["compose", *_, "up", "-d", "--wait"]:
            if state["app_is_unhealthy"]:
                return 1
            state["recreated_on"].append(os.environ["IMAGE_TAG"])
        case ["exec", "-i", "myfreeapps-minio", "mc", *rest] | ["exec", "myfreeapps-minio", "mc", *rest]:
            return _mc(state, rest)
        case _:
            sys.exit(f"fake docker: unknown command {args}")
    return 0


if __name__ == "__main__":
    path = Path(os.environ["FAKE_MINIO_STATE"])
    current = json.loads(path.read_text())
    status = _docker(current, sys.argv[1:])
    current["log"].append(" ".join(sys.argv[1:]))
    path.write_text(json.dumps(current))
    sys.exit(status)
