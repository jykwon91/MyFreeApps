"""Every route with a secret in its path is scrubbed from what Sentry is sent.

``secret_path_route_problems(app)`` walks every route the app serves, including
the ones of included routers. For each whose path template has a parameter named
like a secret (``token``, ``secret``, ``key``...; see
``platform_shared.core.sentry_constants``) it builds an event and a request span
for a request holding a probe value there, runs them through the hooks
``init_sentry`` registers with the Sentry SDK, and returns one line per route
whose probe value is still in either, and one for a hook that isn't registered.
A route named like ``/calendar/{token}.ics`` is covered by the scrub with
nothing listed per app, so this fails only when the scrub is off or can't read a
route's shape.
"""
from __future__ import annotations

import json
from collections.abc import Callable
from typing import cast
from unittest.mock import patch

import sentry_sdk
from fastapi import FastAPI

from platform_shared.core.observability import init_sentry
from platform_shared.core.route_template import is_secret_parameter_name, parameter_names
from platform_shared.testing.mounted_routes import flat_routes

_PROBE = "probe-secret-value-"
_DSN = "https://public@example.invalid/1"
_HOOKS = ("before_send", "before_send_span")


def _registered_hooks() -> dict[str, Callable[..., object]]:
    """The hooks ``init_sentry`` gives ``sentry_sdk.init``, which isn't run."""
    options: dict[str, object] = {}
    with patch.object(sentry_sdk, "init", lambda **kwargs: options.update(kwargs)):
        init_sentry(dsn=_DSN, environment="test")
    return {name: cast(Callable[..., object], options[name]) for name in _HOOKS if options.get(name)}


def _sample_path(template: str) -> str:
    """The template with a probe value in each secret parameter and a plain one in the others."""
    path = template
    for name in parameter_names(template):
        value = f"{_PROBE}{name}" if is_secret_parameter_name(name) else "plain1"
        for placeholder in (f"{{{name}}}", f"{{{name}:path}}", f"{{{name}:uuid}}", f"{{{name}:int}}"):
            path = path.replace(placeholder, value)
    return path


def _secret_templates(app: FastAPI) -> list[str]:
    templates = {
        path
        for route in flat_routes(app)
        if isinstance(path := getattr(route, "path", None), str)
        and any(is_secret_parameter_name(name) for name in parameter_names(path))
    }
    return sorted(templates)


def secret_path_route_problems(app: FastAPI) -> list[str]:
    hooks = _registered_hooks()
    problems = [f"init_sentry registers no {name}, so no secret path value is scrubbed" for name in _HOOKS if name not in hooks]
    for template in _secret_templates(app):
        path = _sample_path(template)
        event = {
            "request": {"url": f"http://testserver{path}"},
            "transaction": template,
            "transaction_info": {"source": "route"},
            "logentry": {"formatted": f"refused {path}"},
        }
        span = {
            "name": template,
            "is_segment": True,
            "attributes": {
                "sentry.segment.name.source": "route",
                "url.path": path,
                "url.full": f"http://testserver{path}",
            },
        }
        if "before_send" in hooks and _PROBE in json.dumps(hooks["before_send"](event, {})):
            problems.append(f"{template}: a secret path value is still in the event Sentry is sent")
        if "before_send_span" in hooks and _PROBE in json.dumps(hooks["before_send_span"](span, {})):
            problems.append(f"{template}: a secret path value is still in the request span Sentry is sent")
    return problems
