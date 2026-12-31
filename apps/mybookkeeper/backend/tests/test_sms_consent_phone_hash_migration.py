"""The migration that gives each text sign-up its number's lookup code, run on rows.

The default suite builds its schema from the models, so the column already
exists here; the fill is run directly against rows holding a stale code. CI's
migration job runs the full upgrade on Postgres.
"""
from __future__ import annotations

import importlib.util
from pathlib import Path
from types import ModuleType

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from app.core.security import phone_lookup_hash
from app.core.sms_consent_constants import SMS_CONSENT_TEXT, SMS_CONSENT_VERSION
from app.models.rent.sms_consent import SmsConsent

MIGRATION_FILE = (
    Path(__file__).resolve().parent.parent
    / "alembic" / "versions" / "smsconsenthash261203_add_sms_consent_phone_hash.py"
)
_STALE = "0" * 64


def _migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("smsconsenthash261203", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


async def _backfill(db: AsyncSession) -> None:
    module = _migration()

    def run(session: Session) -> None:
        module.backfill(session.connection())

    await db.run_sync(run)
    db.expire_all()


async def _add(db: AsyncSession, phone: str, *, consented: bool = True) -> SmsConsent:
    row = SmsConsent(
        signup_name="Alex Sample",
        signup_phone=phone,
        phone_hash=_STALE,
        consented=consented,
        consent_version=SMS_CONSENT_VERSION,
        consent_text=SMS_CONSENT_TEXT,
    )
    db.add(row)
    await db.flush()
    return row


async def _codes(db: AsyncSession) -> dict[str, str]:
    rows = (await db.execute(select(SmsConsent.signup_phone, SmsConsent.phone_hash))).tuples().all()
    return dict(rows)


@pytest.mark.asyncio
async def test_each_row_gets_its_numbers_code(db: AsyncSession) -> None:
    await _add(db, "+17135550100")
    await _add(db, "+17135550199", consented=False)

    await _backfill(db)

    assert await _codes(db) == {
        "+17135550100": phone_lookup_hash("+17135550100"),
        "+17135550199": phone_lookup_hash("+17135550199"),
    }


@pytest.mark.asyncio
async def test_a_number_not_stored_as_e164_gets_the_e164_code(db: AsyncSession) -> None:
    await _add(db, "(713) 555-0100")

    await _backfill(db)

    assert await _codes(db) == {"(713) 555-0100": phone_lookup_hash("+17135550100")}


@pytest.mark.asyncio
async def test_a_row_with_no_readable_number_stops_the_migration(db: AsyncSession) -> None:
    await _add(db, "+17135550100")
    bad = await _add(db, "not a number")

    with pytest.raises(RuntimeError, match="holds no readable phone number") as raised:
        await _backfill(db)
    # SQLite hands the id back without hyphens; Postgres with them.
    assert bad.id.hex in str(raised.value).replace("-", "")


@pytest.mark.asyncio
async def test_an_empty_table_is_fine(db: AsyncSession) -> None:
    await _backfill(db)
    assert await _codes(db) == {}
