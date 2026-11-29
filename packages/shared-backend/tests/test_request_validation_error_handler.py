"""A body JSON allows but UTF-8 can't encode (a lone surrogate) that fails validation is a 422, not a 500."""
from __future__ import annotations

import json

import httpx
import pytest
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, Field

from platform_shared.core.request_validation_error_handler import request_validation_error_handler

_JSON = {"content-type": "application/json"}


class _Note(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(max_length=3)


def _app(*, handled: bool) -> FastAPI:
    app = FastAPI()
    if handled:
        app.add_exception_handler(RequestValidationError, request_validation_error_handler)

    @app.post("/notes")
    async def create_note(note: _Note) -> dict[str, str]:
        return {"title": note.title}

    @app.get("/notes/{note_id}")
    async def get_note(note_id: int) -> dict[str, int]:
        return {"id": note_id}

    return app


def _post(app: FastAPI, body: dict[str, object]) -> httpx.Response:
    return TestClient(app, raise_server_exceptions=False).post("/notes", content=json.dumps(body), headers=_JSON)


@pytest.mark.parametrize(
    "body",
    [
        pytest.param({"title": "a\ud800bcdef"}, id="surrogate-in-an-invalid-value"),
        pytest.param({"title": "ok", "nam\udc00e": 1}, id="surrogate-in-an-unknown-field-name"),
        pytest.param({"title": {"k\ud83d": ["v\ud800"]}}, id="surrogate-in-a-quoted-object"),
        pytest.param({"title": ["\ud800"]}, id="surrogate-in-a-value-of-the-wrong-type"),
    ],
)
def test_a_lone_surrogate_in_a_refused_body_is_a_422(body: dict[str, object]) -> None:
    response = _post(_app(handled=True), body)

    assert response.status_code == 422
    assert isinstance(response.json()["detail"], list)


def test_the_unhandled_app_crashes_on_the_same_body() -> None:
    """Pins the bug the handler fixes, so the cases above can't pass for another reason."""
    assert _post(_app(handled=False), {"title": "a\ud800bcdef"}).status_code == 500


def test_the_422_keeps_the_shape_clients_parse() -> None:
    detail = _post(_app(handled=True), {"title": "a\ud800bcdef"}).json()["detail"]

    assert [(item["loc"], item["type"]) for item in detail] == [(["body", "title"], "string_unicode")]
    assert set(detail[0]) == {"type", "loc", "msg", "input"}
    assert detail[0]["input"] == "a?bcdef"


def test_a_surrogate_in_an_unknown_field_name_is_replaced_not_dropped() -> None:
    detail = _post(_app(handled=True), {"title": "ok", "nam\udc00e": 1}).json()["detail"]

    assert detail[0]["input"] == "nam?e"


def test_keys_and_values_of_a_quoted_object_are_replaced() -> None:
    detail = _post(_app(handled=True), {"title": {"k\ud83d": ["v\ud800"]}}).json()["detail"]

    assert detail[0]["input"] == {"k?": ["v?"]}


def test_text_without_surrogates_is_returned_unchanged() -> None:
    detail = _post(_app(handled=True), {"title": "café \U0001f600 long"}).json()["detail"]

    assert detail[0]["input"] == "café \U0001f600 long"


def test_other_validation_errors_are_not_swallowed() -> None:
    response = TestClient(_app(handled=True), raise_server_exceptions=False).get("/notes/not-a-number")

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["path", "note_id"]


def test_a_valid_body_is_untouched() -> None:
    response = _post(_app(handled=True), {"title": "ok"})

    assert response.status_code == 200
    assert response.json() == {"title": "ok"}
