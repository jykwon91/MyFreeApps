"""The path template of every route mounted on the app.

The app's ``root_path`` is ``/api``, so a request that still carries ``/api`` resolves too; whether
a router declares its own ``/api`` prefix shows in the route table, not in a request's status.
"""
from app.main import app


def app_route_paths() -> set[str]:
    return {path for route in app.routes if (path := getattr(route, "path", ""))}
