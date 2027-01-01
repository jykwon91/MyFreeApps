"""POST /feedback/corrections: a learner flags a correction as wrong.

The report is a WARNING log carrying ids only; the turn must be the caller's and
the index must name a real correction in it.
"""
from __future__ import annotations

import json
import logging
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rate_limit import REPORTS_PER_MINUTE
from app.domain.turn_status import TurnStatus
from app.models.tutor.tutor_turn import TutorTurn
from app.repositories.tutor import tutor_turn_repository

SESSION_BODY = {"language_code": "es", "scenario_slug": "cafe", "level": "beginner"}
SECRET_SPAN = "soy llamo Zorblax"


def _item(error_span: str = SECRET_SPAN) -> dict[str, str]:
    return {
        "error_span": error_span,
        "corrected_span": "me llamo",
        "full_corrected_sentence": "Me llamo Zorblax.",
        "error_type": "verb_form",
        "severity": "noticeable",
        "feedback_move": "recast",
        "explanation": "Use me llamo.",
    }


async def _turn_with(db: AsyncSession, authed, user: dict, corrections_json: str | None) -> tuple[str, str]:
    session_id = (await authed.post("/sessions", json=SESSION_BODY)).json()["id"]
    turn = await tutor_turn_repository.create(
        db,
        TutorTurn(
            session_id=uuid.UUID(session_id),
            user_id=uuid.UUID(user["id"]),
            seq=1,
            learner_text="Hola, soy llamo Zorblax",
            reply_text="Hola",
            corrections_json=corrections_json,
            status=TurnStatus.COMPLETE.value,
        ),
    )
    await db.commit()
    return session_id, str(turn.id)


def _stored(count: int) -> str:
    return json.dumps(
        {"items": [_item(f"{SECRET_SPAN} {n}") for n in range(count)], "retry_prompt": None,
         "scenario_state": {"goals_met": [], "complete": False}},
    )


class TestReportCorrection:
    @pytest.mark.asyncio
    async def test_logs_ids_only_and_answers_204(
        self, user_factory, as_user, db: AsyncSession, caplog: pytest.LogCaptureFixture,
    ) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            session_id, turn_id = await _turn_with(db, authed, user, _stored(2))
            with caplog.at_level(logging.WARNING, logger="app.services.tutor.correction_report_service"):
                resp = await authed.post("/feedback/corrections", json={"turn_id": turn_id, "correction_index": 1})
        assert resp.status_code == 204, resp.text
        [record] = [r for r in caplog.records if r.name == "app.services.tutor.correction_report_service"]
        # The app's log format prints only the message, so the ids must be in it.
        message = record.getMessage()
        for expected in (f"user_id={user['id']}", f"session_id={session_id}", f"turn_id={turn_id}", "correction_index=1"):
            assert expected in message
        assert "Zorblax" not in caplog.text

    @pytest.mark.asyncio
    @pytest.mark.parametrize("index", [2, 99])
    async def test_an_index_past_the_corrections_is_404(
        self, user_factory, as_user, db: AsyncSession, index: int,
    ) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            _, turn_id = await _turn_with(db, authed, user, _stored(2))
            resp = await authed.post("/feedback/corrections", json={"turn_id": turn_id, "correction_index": index})
        assert resp.status_code == 404
        assert resp.json()["detail"] == "correction_not_found"

    @pytest.mark.asyncio
    async def test_a_turn_with_no_corrections_is_404(self, user_factory, as_user, db: AsyncSession) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            _, turn_id = await _turn_with(db, authed, user, None)
            resp = await authed.post("/feedback/corrections", json={"turn_id": turn_id, "correction_index": 0})
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_another_learners_turn_and_a_missing_one_look_the_same(
        self, user_factory, as_user, db: AsyncSession,
    ) -> None:
        alice = await user_factory()
        bob = await user_factory()
        async with await as_user(alice) as a:
            _, turn_id = await _turn_with(db, a, alice, _stored(1))
        async with await as_user(bob) as b:
            theirs = await b.post("/feedback/corrections", json={"turn_id": turn_id, "correction_index": 0})
            missing = await b.post("/feedback/corrections", json={"turn_id": str(uuid.uuid4()), "correction_index": 0})
        assert (theirs.status_code, theirs.json()) == (missing.status_code, missing.json()) == (404, {"detail": "correction_not_found"})

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "body",
        [
            {"turn_id": "not-a-uuid", "correction_index": 0},
            {"turn_id": str(uuid.uuid4()), "correction_index": -1},
            {"turn_id": str(uuid.uuid4()), "correction_index": 0, "text": "extra"},
            {"correction_index": 0},
        ],
    )
    async def test_rejects_a_malformed_body(self, user_factory, as_user, body: dict[str, object]) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            resp = await authed.post("/feedback/corrections", json=body)
        assert resp.status_code == 422

    @pytest.mark.asyncio
    async def test_needs_a_signed_in_learner(self, client) -> None:
        resp = await client.post("/feedback/corrections", json={"turn_id": str(uuid.uuid4()), "correction_index": 0})
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_a_burst_of_reports_is_limited_per_learner(
        self, user_factory, as_user, db: AsyncSession,
    ) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            _, turn_id = await _turn_with(db, authed, user, _stored(1))
            body = {"turn_id": turn_id, "correction_index": 0}
            codes = [(await authed.post("/feedback/corrections", json=body)).status_code for _ in range(REPORTS_PER_MINUTE + 1)]
        assert codes[:REPORTS_PER_MINUTE] == [204] * REPORTS_PER_MINUTE
        assert codes[-1] == 429
