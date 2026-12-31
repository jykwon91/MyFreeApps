"""A stand-in for ``docker`` on the server, for infra/bootstrap-app-minio.sh.

Keeps MinIO's users and policies, and the running containers, in the JSON file named by ``FAKE_MINIO_STATE`` and
appends what it was asked to do to its ``log``. Refuses a command it doesn't know, so a
script that starts using another one has to teach it here.
"""
import json
import os
import re
import sys
from pathlib import Path
from typing import Any


def _refuse(code: str) -> int:
    print(json.dumps({"status": "error", "error": {"cause": {"error": {"Code": code}}}}))
    return 1


def _user_info(state: dict[str, Any], key: str) -> int:
    if key in state["root_children"]:
        return _refuse("XMinioIAMActionNotAllowed")
    if key not in state["users"]:
        return _refuse("XMinioAdminNoSuchUser")
    print(json.dumps(
        {"status": "success", "accessKey": key, "policyName": ",".join(state["users"][key])},
        separators=(",", ":"),
    ))
    return 0


def _mc(state: dict[str, Any], args: list[str]) -> int:
    words = [arg for arg in args if arg != "--json"]
    if state["fails"] and state["fails"] in " ".join(words):
        return _refuse("XMinioServerNotInitialized")
    match words:
        case ["alias", "set", "local", _, user, password]:
            return 0 if [user, password] == state["root"] else 1
        case ["admin", "user", "info", "local", key]:
            return _user_info(state, key)
        case ["admin", "user", "add", "local", key, _]:
            state["users"][key] = []
        case ["admin", "user", "remove", "local", key]:
            del state["users"][key]
        case ["admin", "user", "svcacct", "info", "local", key]:
            return 0 if key in state["root_children"] else _refuse("XMinioInvalidIAMCredentials")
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


def _key_in_env_files(app: Path) -> str:
    """The key a new container gets: compose's own .env wins."""
    text = "".join(
        file.read_text() for file in (app / "backend" / ".env.docker", app / ".env") if file.exists()
    )
    return re.findall(r"^MINIO_ACCESS_KEY=(.*)$", text, re.MULTILINE)[-1]


def _docker(state: dict[str, Any], args: list[str]) -> int:
    if state["docker_fails"] and re.match(state["docker_fails"], " ".join(args)):
        return 1
    match args:
        case ["ps", "--format", "{{.Names}}"]:
            print("myfreeapps-minio")
        case ["ps", "-q"]:
            print("\n".join(state["containers"]))
        case ["ps", "-q", "--filter", label]:
            project = label.removeprefix("label=com.docker.compose.project=")
            print("\n".join(name for name in state["containers"] if name.startswith(f"{project}-")))
        case ["inspect", "--format", "{{.Config.Image}}", *names]:
            print("\n".join(state["containers"][name]["image"] for name in names))
        case ["inspect", "--format", _, *names]:
            for name in names:
                container = state["containers"][name]
                start = f"/{name} [{name.rsplit('-', 2)[0]}]"
                print(f"{start} PATH=/bin\n{start} {container.get('key_name', 'MINIO_ACCESS_KEY')}={container['key']}")
        case ["compose", "--project-directory", app, *_, "up", "-d", "--wait"]:
            if state["app_is_unhealthy"]:
                return 1
            state["recreated_on"].append(os.environ["IMAGE_TAG"])
            for name, container in state["containers"].items():
                if name.startswith(f"{Path(app).name}-") and name not in state["not_recreated"]:
                    container["key"] = _key_in_env_files(Path(app))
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
