"""Every route an app serves, including the ones of included routers."""
from __future__ import annotations

import fastapi.routing as fastapi_routing
from fastapi import FastAPI


def flat_routes(app: FastAPI) -> list[object]:
    # FastAPI 0.140+ keeps included routers as lazy entries and flattens them with
    # iter_route_contexts (the walk its own OpenAPI generator uses); older versions
    # copy every route into app.routes.
    iterate = getattr(fastapi_routing, "iter_route_contexts", None)
    return list(iterate(app.routes)) if iterate is not None else list(app.routes)
