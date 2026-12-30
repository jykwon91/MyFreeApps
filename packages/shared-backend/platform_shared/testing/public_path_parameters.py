"""A signed-out route's path parameter is named like a secret, or listed as public with a reason.

The Sentry scrub (``platform_shared.core.sentry_path_scrubbing``) knows a path holds a
secret by the name of its parameter, so a capability link whose parameter is called
``order_id`` is sent to Sentry whole. ``public_path_parameter_problems(app, public=...)``
walks every route a signed-out caller reaches (``anonymous_routes.AnonymousRouteWalk``)
and returns one line per route with path parameters, none named like a secret, that
``public`` (path template -> why its parameters aren't secret) doesn't list, and one per
``public`` entry that names no such route, so the list can't go stale.
"""
from __future__ import annotations

from collections.abc import Mapping

from fastapi import FastAPI

from platform_shared.core.route_template import is_secret_parameter_name, parameter_names
from platform_shared.testing.anonymous_routes import AnonymousRouteWalk


def public_path_parameter_problems(app: FastAPI, *, public: Mapping[str, str]) -> list[str]:
    problems: list[str] = []
    needing_a_reason: set[str] = set()
    for verdict in AnonymousRouteWalk(app).verdicts():
        method, _, template = verdict.name.partition(" ")
        names = parameter_names(template)
        if verdict.signed_in or not names or any(is_secret_parameter_name(name) for name in names):
            continue
        needing_a_reason.add(template)
        if template not in public:
            problems.append(
                f"{verdict.name}: a signed-out route whose path parameters ({', '.join(names)}) are not named like "
                "a secret: if the path is a capability link, name the parameter token, secret or key; "
                "if it is public by design, list its path with the reason"
            )
    problems.extend(
        f"{template}: listed as public but no signed-out route has it with plain path parameters"
        for template in sorted(set(public) - needing_a_reason)
    )
    return problems
