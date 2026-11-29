"""HTTP route tests for the public, unauthenticated welcome-manual share link.

Mirrors test_public_inquiries_api.py's style: mocks the service layer for
status-code/shape contract tests, plus one end-to-end-ish test through the
real service (patched DB session) to exercise the actual lockout + guest-safe
projection.
"""
from __future__ import annotations

from contextlib import asynccontextmanager
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import rate_limit
from app.core.rate_limit import ClientNetworkLimiter
from app.core.welcome_manual_constants import SHARE_UNLOCK_MAX_ATTEMPTS
from app.main import app
from app.models.organization.organization import Organization
from app.models.user.user import User
from app.models.welcome_manuals.welcome_manual import WelcomeManual
from app.repositories.welcome_manuals import welcome_manual_repo
from app.schemas.welcome_manuals.public_welcome_manual_response import (
    PublicWelcomeManualResponse,
)
from app.services.welcome_manuals import welcome_manual_share_service


def patch_share_service(name: str, **kwargs):
    return patch.object(welcome_manual_share_service, name, **kwargs)


@pytest.fixture(autouse=True)
def _reset_unlock_limiter() -> None:
    rate_limit.welcome_manual_unlock_limiter.reset()


class TestGate:
    def test_shared_manual_returns_requires_pin_only(self) -> None:
        with patch_share_service("get_public_gate", return_value=True):
            client = TestClient(app)
            response = client.get("/public/welcome-manuals/some-token")
        assert response.status_code == 200
        assert response.json() == {"requires_pin": True}

    def test_unknown_token_404(self) -> None:
        with patch_share_service("get_public_gate", return_value=False):
            client = TestClient(app)
            response = client.get("/public/welcome-manuals/unknown-token")
        assert response.status_code == 404


class TestUnlock:
    def test_correct_pin_returns_manual(self) -> None:
        fake = PublicWelcomeManualResponse(title="Cabin Guide", sections=[], places=[])
        with patch_share_service("unlock_public", return_value=fake):
            client = TestClient(app)
            response = client.post(
                "/public/welcome-manuals/some-token/unlock", json={"pin": "1234"},
            )
        assert response.status_code == 200
        body = response.json()
        assert body["title"] == "Cabin Guide"
        assert "organization_id" not in body
        assert "share_token" not in body
        assert "share_pin" not in body

    def test_wrong_pin_401(self) -> None:
        with patch_share_service(
            "unlock_public",
            side_effect=welcome_manual_share_service.IncorrectPinError("nope"),
        ):
            client = TestClient(app)
            response = client.post(
                "/public/welcome-manuals/some-token/unlock", json={"pin": "0000"},
            )
        assert response.status_code == 401
        assert response.json() == {"detail": "incorrect_pin"}

    def test_unknown_token_404(self) -> None:
        with patch_share_service(
            "unlock_public",
            side_effect=welcome_manual_share_service.ManualNotFoundError("nope"),
        ):
            client = TestClient(app)
            response = client.post(
                "/public/welcome-manuals/unknown-token/unlock", json={"pin": "0000"},
            )
        assert response.status_code == 404

    def test_pin_not_in_query_string(self) -> None:
        """The PIN must travel in the body — a query-string variant is not a
        registered route at all (422/404, never processed as the PIN)."""
        client = TestClient(app)
        response = client.post(
            "/public/welcome-manuals/some-token/unlock?pin=1234", json={},
        )
        # Missing required body field -> 422 (proves query string is ignored).
        assert response.status_code == 422


class TestUnlockEndToEnd:
    """Real service, real (in-memory) DB, real ClientNetworkLimiter — exercises the
    actual lockout behavior through the HTTP layer."""

    @staticmethod
    def _patch_db(db: AsyncSession):
        @asynccontextmanager
        async def _fake():
            yield db

        return patch.multiple(
            "app.services.welcome_manuals.welcome_manual_share_service",
            AsyncSessionLocal=_fake,
            unit_of_work=_fake,
        )

    @pytest.mark.asyncio
    async def test_lockout_returns_429_over_http(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        manual = await welcome_manual_repo.create_manual(
            db, organization_id=test_org.id, user_id=test_user.id,
            property_id=None, title="Cabin Guide", intro_text=None,
        )
        await db.commit()

        with self._patch_db(db):
            enabled = await welcome_manual_share_service.enable_share(
                test_org.id, test_user.id, manual.id,
            )
            await db.commit()

            wrong = "0000" if enabled.share_pin != "0000" else "1111"
            client = TestClient(app)
            for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS):
                r = client.post(
                    f"/public/welcome-manuals/{enabled.share_token}/unlock",
                    json={"pin": wrong},
                )
                assert r.status_code == 401

            locked = client.post(
                f"/public/welcome-manuals/{enabled.share_token}/unlock",
                json={"pin": enabled.share_pin},
            )
        assert locked.status_code == 429

    @pytest.mark.asyncio
    async def test_lockout_not_escapable_by_rotating_xforwarded_for(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """Regression for the spoofable-lockout finding: the lockout is keyed
        on the manual (persisted on the row), NOT on the client IP. An
        attacker rotating ``X-Forwarded-For`` (which Caddy appends, so it's
        guest-controlled) must NOT earn a fresh attempt budget."""
        manual = await welcome_manual_repo.create_manual(
            db, organization_id=test_org.id, user_id=test_user.id,
            property_id=None, title="Cabin Guide", intro_text=None,
        )
        await db.commit()

        with self._patch_db(db):
            enabled = await welcome_manual_share_service.enable_share(
                test_org.id, test_user.id, manual.id,
            )
            await db.commit()

            wrong = "0000" if enabled.share_pin != "0000" else "1111"
            client = TestClient(app)
            # Exhaust the budget, each request from a DIFFERENT spoofed IP.
            for i in range(SHARE_UNLOCK_MAX_ATTEMPTS):
                r = client.post(
                    f"/public/welcome-manuals/{enabled.share_token}/unlock",
                    json={"pin": wrong},
                    headers={"X-Forwarded-For": f"9.9.9.{i}"},
                )
                assert r.status_code == 401

            # A brand-new spoofed IP does not reset the budget — still locked.
            locked = client.post(
                f"/public/welcome-manuals/{enabled.share_token}/unlock",
                json={"pin": enabled.share_pin},
                headers={"X-Forwarded-For": "203.0.113.7"},
            )
        assert locked.status_code == 429


class TestUnlockAttemptLimits:
    @pytest.mark.asyncio
    async def test_lockout_uses_committed_count_not_stale_loaded_state(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """Concurrent guesses must not each count against a stale snapshot.

        The manual is already loaded in the session with a count of 0 when
        another connection commits SHARE_UNLOCK_MAX_ATTEMPTS - 1 failures. One
        more wrong guess must hit the lockout; reading the stale 0 would not.
        """
        manual = await welcome_manual_repo.create_manual(
            db, organization_id=test_org.id, user_id=test_user.id,
            property_id=None, title="Cabin Guide", intro_text=None,
        )
        await db.commit()

        with TestUnlockEndToEnd._patch_db(db):
            enabled = await welcome_manual_share_service.enable_share(
                test_org.id, test_user.id, manual.id,
            )
            await db.commit()
            assert manual.failed_unlock_count == 0  # stale copy now in the identity map

            await db.execute(
                update(WelcomeManual)
                .where(WelcomeManual.id == manual.id)
                .values(failed_unlock_count=SHARE_UNLOCK_MAX_ATTEMPTS - 1)
                .execution_options(synchronize_session=False)
            )
            await db.commit()

            wrong = "0000" if enabled.share_pin != "0000" else "1111"
            with pytest.raises(welcome_manual_share_service.IncorrectPinError):
                await welcome_manual_share_service.unlock_public(enabled.share_token, wrong)

            locked = await welcome_manual_repo.get_by_share_token(db, enabled.share_token)
        assert locked is not None
        assert locked.unlock_locked_until is not None

    @pytest.mark.asyncio
    async def test_lookup_for_update_emits_row_lock(self) -> None:
        statements: list[object] = []

        class _Recorder:
            async def execute(self, query: object) -> MagicMock:
                statements.append(query)
                result = MagicMock()
                result.scalar_one_or_none.return_value = None
                return result

        await welcome_manual_repo.get_by_share_token(_Recorder(), "nope", for_update=True)  # type: ignore[arg-type]
        await welcome_manual_repo.get_by_share_token(_Recorder(), "nope")  # type: ignore[arg-type]
        locked, unlocked = statements
        assert locked._for_update_arg is not None  # type: ignore[attr-defined]
        assert locked.get_execution_options()["populate_existing"] is True  # type: ignore[attr-defined]
        assert unlocked._for_update_arg is None  # type: ignore[attr-defined]

    def test_wrong_pins_across_guides_hit_the_network_limit(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=900)
        client = TestClient(app)
        with patch.object(
            rate_limit, "welcome_manual_unlock_limiter", limiter,
        ), patch_share_service(
            "unlock_public",
            side_effect=welcome_manual_share_service.IncorrectPinError("wrong"),
        ):
            codes = [
                client.post(
                    f"/public/welcome-manuals/guide-{i}/unlock", json={"pin": "1234"},
                ).status_code
                for i in range(3)
            ]
        assert codes == [401, 401, 429]

    def test_correct_pins_are_not_counted(self) -> None:
        """A guest reopening their guide many times is never refused."""
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=900)
        fake = PublicWelcomeManualResponse(title="Cabin Guide", sections=[], places=[])
        client = TestClient(app)
        with patch.object(
            rate_limit, "welcome_manual_unlock_limiter", limiter,
        ), patch_share_service("unlock_public", return_value=fake):
            codes = [
                client.post(
                    "/public/welcome-manuals/some-token/unlock", json={"pin": "1234"},
                ).status_code
                for _ in range(5)
            ]
        assert codes == [200] * 5

    def test_unknown_tokens_are_not_counted(self) -> None:
        """Share tokens are unguessable and the gate check is unlimited, so a
        404 here is no PIN guess."""
        limiter = ClientNetworkLimiter(max_attempts=2, window_seconds=900)
        client = TestClient(app)
        with patch.object(
            rate_limit, "welcome_manual_unlock_limiter", limiter,
        ), patch_share_service(
            "unlock_public",
            side_effect=welcome_manual_share_service.ManualNotFoundError("nope"),
        ):
            codes = [
                client.post(
                    "/public/welcome-manuals/unknown-token/unlock", json={"pin": "1234"},
                ).status_code
                for _ in range(3)
            ]
        assert codes == [404, 404, 404]

    def test_a_full_network_is_refused_before_the_pin_is_checked(self) -> None:
        limiter = ClientNetworkLimiter(max_attempts=1, window_seconds=900)
        fake = PublicWelcomeManualResponse(title="Cabin Guide", sections=[], places=[])
        client = TestClient(app)
        with patch.object(rate_limit, "welcome_manual_unlock_limiter", limiter):
            with patch_share_service(
                "unlock_public",
                side_effect=welcome_manual_share_service.IncorrectPinError("wrong"),
            ):
                wrong = client.post("/public/welcome-manuals/t/unlock", json={"pin": "0000"})
            with patch_share_service("unlock_public", return_value=fake) as unlock:
                refused = client.post("/public/welcome-manuals/t/unlock", json={"pin": "1234"})
        assert (wrong.status_code, refused.status_code) == (401, 429)
        unlock.assert_not_called()
