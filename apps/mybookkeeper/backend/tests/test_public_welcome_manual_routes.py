"""HTTP route tests for the public, unauthenticated welcome-manual share link.

Mirrors test_public_inquiries_api.py's style: mocks the service layer for
status-code/shape contract tests, plus one end-to-end-ish test through the
real service (patched DB session) to exercise the actual lockout + guest-safe
projection.
"""
from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import rate_limit
from app.core.rate_limit import ClientNetworkLimiter
from app.core.security import guide_unlock_network_digest
from app.core.welcome_manual_constants import SHARE_UNLOCK_MAX_ATTEMPTS
from app.main import app
from app.models.organization.organization import Organization
from app.models.user.user import User
from app.models.welcome_manuals.welcome_manual import WelcomeManual
from app.models.welcome_manuals.welcome_manual_unlock_attempt import (
    WelcomeManualUnlockAttempt,
)
from app.repositories.welcome_manuals import (
    welcome_manual_repo,
    welcome_manual_unlock_attempt_repo,
)
from app.schemas.welcome_manuals.public_welcome_manual_response import (
    PublicWelcomeManualResponse,
)
from app.schemas.welcome_manuals.welcome_manual_share_response import (
    WelcomeManualShareResponse,
)
from app.services.welcome_manuals import welcome_manual_share_service

CLIENT_NETWORK = "198.51.100.10"
CLIENT_DIGEST = guide_unlock_network_digest(CLIENT_NETWORK)


def patch_share_service(name: str, **kwargs):
    return patch.object(welcome_manual_share_service, name, **kwargs)


def _wrong_pin(pin: str) -> str:
    zeros = "0" * len(pin)
    return zeros if pin != zeros else "1" * len(pin)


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

    def test_frozen_share_answers_like_a_revoked_one(self) -> None:
        """No retry helps a frozen share, so it is not a 429; the guest page
        shows its "ask your host for an updated link" state for a 404."""
        with patch_share_service(
            "unlock_public",
            side_effect=welcome_manual_share_service.ShareFrozenError("frozen"),
        ):
            client = TestClient(app)
            response = client.post(
                "/public/welcome-manuals/some-token/unlock", json={"pin": "123456"},
            )
        assert response.status_code == 404
        assert response.json() == {"detail": "Guide not found"}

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

            wrong = _wrong_pin(enabled.share_pin)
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

    @staticmethod
    async def _shared_manual(
        db: AsyncSession, test_user: User, test_org: Organization, title: str = "Cabin Guide",
    ) -> WelcomeManualShareResponse:
        manual = await welcome_manual_repo.create_manual(
            db, organization_id=test_org.id, user_id=test_user.id,
            property_id=None, title=title, intro_text=None,
        )
        await db.commit()
        enabled = await welcome_manual_share_service.enable_share(
            test_org.id, test_user.id, manual.id,
        )
        await db.commit()
        return enabled

    @pytest.mark.asyncio
    async def test_one_visitor_locked_out_does_not_lock_out_another(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """Someone with the link burning their guesses must not lock the manual
        for every other guest: the lockout is keyed on (manual, client network)."""
        with self._patch_db(db):
            enabled = await self._shared_manual(db, test_user, test_org)
            wrong = _wrong_pin(enabled.share_pin)
            url = f"/public/welcome-manuals/{enabled.share_token}/unlock"
            client = TestClient(app)
            for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS):
                r = client.post(url, json={"pin": wrong}, headers={"X-Forwarded-For": "9.9.9.9"})
                assert r.status_code == 401
            # The burning visitor stays locked, even with the right PIN.
            burned = client.post(
                url, json={"pin": enabled.share_pin}, headers={"X-Forwarded-For": "9.9.9.9"},
            )
            # A different guest on the same manual is unaffected.
            other = client.post(
                url, json={"pin": enabled.share_pin}, headers={"X-Forwarded-For": "203.0.113.7"},
            )
        assert burned.status_code == 429
        assert other.status_code == 200

    @pytest.mark.asyncio
    async def test_addresses_in_one_ipv6_64_share_one_lockout(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """The visitor is the /64, as for every per-client limit: rotating
        addresses inside it gets no fresh budget, but the next /64 is someone else."""
        with self._patch_db(db):
            enabled = await self._shared_manual(db, test_user, test_org)
            wrong = _wrong_pin(enabled.share_pin)
            url = f"/public/welcome-manuals/{enabled.share_token}/unlock"
            client = TestClient(app)
            for i in range(SHARE_UNLOCK_MAX_ATTEMPTS):
                r = client.post(
                    url, json={"pin": wrong}, headers={"X-Forwarded-For": f"2001:db8:1:2::{i + 1}"},
                )
                assert r.status_code == 401
            same_64 = client.post(
                url, json={"pin": enabled.share_pin}, headers={"X-Forwarded-For": "2001:db8:1:2::ffff"},
            )
            next_64 = client.post(
                url, json={"pin": enabled.share_pin}, headers={"X-Forwarded-For": "2001:db8:1:3::1"},
            )
            rows = (await db.execute(
                select(WelcomeManualUnlockAttempt).execution_options(populate_existing=True)
            )).scalars().all()
        assert same_64.status_code == 429
        assert next_64.status_code == 200
        # Every address in the /64 went to one row, stored as a keyed hash of
        # the network, never the network or an address itself.
        (row,) = rows
        assert row.network_hmac == guide_unlock_network_digest("2001:db8:1:2::/64")
        assert len(row.network_hmac) == 64
        assert "2001" not in row.network_hmac
        assert row.network_hmac != guide_unlock_network_digest("2001:db8:1:2::1")

    @pytest.mark.asyncio
    async def test_a_frozen_share_link_is_not_found(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """Through the real gate route: a frozen share answers like a revoked one."""
        with self._patch_db(db):
            enabled = await self._shared_manual(db, test_user, test_org)
            client = TestClient(app)
            url = f"/public/welcome-manuals/{enabled.share_token}"
            before = client.get(url)
            await db.execute(
                update(WelcomeManual)
                .where(WelcomeManual.share_token == enabled.share_token)
                .values(share_frozen_at=datetime.now(timezone.utc))
            )
            await db.commit()
            gate = await welcome_manual_share_service.get_public_gate(enabled.share_token)
            after = client.get(url)
            unlock = client.post(f"{url}/unlock", json={"pin": enabled.share_pin})
        assert before.status_code == 200
        assert gate is False
        assert after.status_code == 404
        assert unlock.status_code == 404

    @pytest.mark.asyncio
    async def test_network_limit_across_guides_still_applies_with_per_visitor_lockout(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """A visitor locked out of guide A who moves on to guide B is stopped by
        the per-network limit, even with B's correct PIN."""
        limiter = ClientNetworkLimiter(max_attempts=SHARE_UNLOCK_MAX_ATTEMPTS + 1, window_seconds=900)
        headers = {"X-Forwarded-For": "9.9.9.9"}
        with self._patch_db(db), patch.object(rate_limit, "welcome_manual_unlock_limiter", limiter):
            guide_a = await self._shared_manual(db, test_user, test_org, title="Guide A")
            guide_b = await self._shared_manual(db, test_user, test_org, title="Guide B")
            client = TestClient(app)
            url_a = f"/public/welcome-manuals/{guide_a.share_token}/unlock"
            url_b = f"/public/welcome-manuals/{guide_b.share_token}/unlock"
            codes = [
                client.post(url_a, json={"pin": _wrong_pin(guide_a.share_pin)}, headers=headers).status_code
                for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS)
            ]
            codes.append(
                client.post(url_b, json={"pin": _wrong_pin(guide_b.share_pin)}, headers=headers).status_code,
            )
            refused = client.post(url_b, json={"pin": guide_b.share_pin}, headers=headers)
            elsewhere = client.post(
                url_b, json={"pin": guide_b.share_pin}, headers={"X-Forwarded-For": "203.0.113.7"},
            )
        assert codes == [401] * (SHARE_UNLOCK_MAX_ATTEMPTS + 1)
        assert refused.status_code == 429
        assert elsewhere.status_code == 200

    def test_route_passes_the_client_network_key(self) -> None:
        fake = PublicWelcomeManualResponse(title="Cabin Guide", sections=[], places=[])
        client = TestClient(app)
        with patch_share_service("unlock_public", return_value=fake) as unlock:
            client.post(
                "/public/welcome-manuals/tok/unlock", json={"pin": "1234"},
                headers={"X-Forwarded-For": "2001:db8:1:2::abcd"},
            )
        unlock.assert_awaited_once_with("tok", "1234", "2001:db8:1:2::/64")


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
            db.add(WelcomeManualUnlockAttempt(
                manual_id=manual.id, network_hmac=CLIENT_DIGEST, failed_count=0,
            ))
            await db.commit()
            attempt = await welcome_manual_unlock_attempt_repo.get(db, manual.id, CLIENT_DIGEST)
            assert attempt is not None and attempt.failed_count == 0  # stale copy now in the identity map

            await db.execute(
                update(WelcomeManualUnlockAttempt)
                .where(WelcomeManualUnlockAttempt.manual_id == manual.id)
                .values(failed_count=SHARE_UNLOCK_MAX_ATTEMPTS - 1)
                .execution_options(synchronize_session=False)
            )
            await db.commit()

            wrong = _wrong_pin(enabled.share_pin)
            with pytest.raises(welcome_manual_share_service.IncorrectPinError):
                await welcome_manual_share_service.unlock_public(enabled.share_token, wrong, CLIENT_NETWORK)

            locked = await welcome_manual_unlock_attempt_repo.get(db, manual.id, CLIENT_DIGEST)
        assert locked is not None
        assert locked.locked_until is not None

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

    @pytest.mark.asyncio
    async def test_attempt_lookup_rereads_the_committed_row(self) -> None:
        """Under the manual's row lock, the visitor's count must be read fresh, not
        from a copy an earlier statement left in the session."""
        statements: list[object] = []

        class _Recorder:
            async def execute(self, query: object) -> MagicMock:
                statements.append(query)
                result = MagicMock()
                result.scalar_one_or_none.return_value = None
                return result

        await welcome_manual_unlock_attempt_repo.get(_Recorder(), uuid.uuid4(), CLIENT_DIGEST)  # type: ignore[arg-type]
        await welcome_manual_unlock_attempt_repo.get(  # type: ignore[arg-type]
            _Recorder(), uuid.uuid4(), CLIENT_DIGEST, for_update=True,
        )
        plain, locked = statements
        assert plain.get_execution_options()["populate_existing"] is True  # type: ignore[attr-defined]
        assert plain._for_update_arg is None  # type: ignore[attr-defined]
        assert locked.get_execution_options()["populate_existing"] is True  # type: ignore[attr-defined]
        assert locked._for_update_arg is not None  # type: ignore[attr-defined]

    @pytest.mark.asyncio
    async def test_unlock_locks_the_manual_row_before_reading_the_visitor_count(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        """Concurrent guesses serialize on the manual's row lock, which must be
        taken before the counts that get bumped are read. Otherwise two guesses
        could both read the same count (or both insert the first row) and let
        extra guesses through. A plain read comes first, only to refuse a
        blocked guess without queueing on the lock. SQLite can't lock, so this
        checks the order and arguments of the calls."""
        calls: list[tuple[str, dict[str, object]]] = []
        real_manual_lookup = welcome_manual_repo.get_by_share_token
        real_attempt_lookup = welcome_manual_unlock_attempt_repo.get
        real_record = welcome_manual_unlock_attempt_repo.record_failed_unlock

        async def manual_lookup(*args: object, **kwargs: object) -> object:
            calls.append(("manual", kwargs))
            return await real_manual_lookup(*args, **kwargs)  # type: ignore[arg-type]

        async def attempt_lookup(*args: object, **kwargs: object) -> object:
            calls.append(("attempt", kwargs))
            return await real_attempt_lookup(*args, **kwargs)  # type: ignore[arg-type]

        async def record(*args: object, **kwargs: object) -> None:
            calls.append(("record", {}))
            await real_record(*args, **kwargs)  # type: ignore[arg-type]

        with TestUnlockEndToEnd._patch_db(db):
            enabled = await TestUnlockEndToEnd._shared_manual(db, test_user, test_org)
            with patch.object(welcome_manual_repo, "get_by_share_token", side_effect=manual_lookup), \
                    patch.object(welcome_manual_unlock_attempt_repo, "get", side_effect=attempt_lookup), \
                    patch.object(
                        welcome_manual_unlock_attempt_repo, "record_failed_unlock", side_effect=record,
                    ):
                with pytest.raises(welcome_manual_share_service.IncorrectPinError):
                    await welcome_manual_share_service.unlock_public(
                        enabled.share_token, _wrong_pin(enabled.share_pin), CLIENT_NETWORK,
                    )
        assert [name for name, _ in calls] == ["manual", "attempt", "manual", "attempt", "record"]
        # Manual first, then its attempt row: the plain pre-read locks neither,
        # the re-read locks both, the manual first (the other order could deadlock).
        assert [kwargs for _, kwargs in calls[:4]] == [
            {}, {"for_update": False}, {"for_update": True}, {"for_update": True},
        ]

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
        """Share tokens are unguessable, so a 404 here is no PIN guess: it spends the
        share-link budget (welcome_manual_gate_limiter), never the wrong-PIN one."""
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

    @pytest.mark.parametrize("pin", ["é", "12ab", "１２３４５６", "", "1234567890123"])
    def test_a_pin_that_is_not_1_to_12_digits_is_refused_and_not_counted(self, pin: str) -> None:
        """Only ASCII digits reach the service: ``hmac.compare_digest`` raises on
        non-ASCII text, so "é" was a 500. Neither the network limit nor the
        service counts the refused body."""
        limiter = ClientNetworkLimiter(max_attempts=1, window_seconds=900)
        client = TestClient(app)
        with patch.object(rate_limit, "welcome_manual_unlock_limiter", limiter):
            with patch_share_service("unlock_public") as unlock:
                codes = [
                    client.post("/public/welcome-manuals/t/unlock", json={"pin": pin}).status_code
                    for _ in range(2)
                ]
            # The network's one allowed wrong PIN is still unspent.
            with patch_share_service(
                "unlock_public",
                side_effect=welcome_manual_share_service.IncorrectPinError("wrong"),
            ):
                wrong = client.post("/public/welcome-manuals/t/unlock", json={"pin": "000000"})
        assert codes == [422, 422]
        unlock.assert_not_called()
        assert wrong.status_code == 401
