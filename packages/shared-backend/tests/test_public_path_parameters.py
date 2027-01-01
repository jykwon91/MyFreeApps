"""``public_path_parameter_problems``: a signed-out path parameter is secret-named or listed with a reason."""
from __future__ import annotations

from fastapi import FastAPI

from platform_shared.testing.public_path_parameters import public_path_parameter_problems


def _app() -> FastAPI:
    app = FastAPI()

    @app.get("/invites/{token}/info")
    def _secret(token: str) -> None: ...

    @app.get("/listings/public/{slug}")
    def _listed(slug: str) -> None: ...

    @app.get("/public/orders/{order_id}")
    def _capability_link_named_plainly(order_id: str) -> None: ...

    @app.get("/health")
    def _no_parameter() -> None: ...

    return app


def test_a_plainly_named_parameter_that_is_not_listed_is_a_problem_and_nothing_else_is() -> None:
    problems = public_path_parameter_problems(_app(), public={"/listings/public/{slug}": "a listing's public URL"})
    assert len(problems) == 1
    assert problems[0].startswith("GET /public/orders/{order_id}: a signed-out route whose path parameters (order_id)")


def test_a_listed_route_and_a_secret_named_one_pass() -> None:
    public = {"/listings/public/{slug}": "a listing's public URL", "/public/orders/{order_id}": "public by design"}
    assert public_path_parameter_problems(_app(), public=public) == []


def test_a_listing_no_route_needs_is_a_problem() -> None:
    public = {
        "/listings/public/{slug}": "a",
        "/public/orders/{order_id}": "b",
        "/invites/{token}/info": "named like a secret, so needs no reason",
        "/gone/{slug}": "no such route",
    }
    assert public_path_parameter_problems(_app(), public=public) == [
        "/gone/{slug}: listed as public but no signed-out route has it with plain path parameters",
        "/invites/{token}/info: listed as public but no signed-out route has it with plain path parameters",
    ]
