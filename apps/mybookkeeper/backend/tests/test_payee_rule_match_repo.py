"""The rows a payee rule could refile: which ones, in what order, and how they are locked."""
import datetime as dt
import uuid
from decimal import Decimal

import pytest
from sqlalchemy.dialects import postgresql
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.vendors import normalize_vendor
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories.classification import payee_rule_match_repo
from tests import test_transaction_routes as routes

org = routes.org
owner = routes.owner

PAYEE = "Zelle payment to Jason Law"


def _row(org: Organization, owner: User, day: int, **fields: object) -> Transaction:
    values: dict[str, object] = {
        "id": uuid.uuid4(), "organization_id": org.id, "user_id": owner.id,
        "transaction_date": dt.date(2026, 6, day), "tax_year": 2026, "vendor": PAYEE,
        "amount": Decimal("100.00"), "transaction_type": "expense", "category": "other_expense",
        "status": "approved", "transaction_scope": "rental", "tax_relevant": True, "tags": [],
    }
    values.update(fields)
    return Transaction(**values)


def _postgres_sql(*, lock: bool) -> str:
    stmt = payee_rule_match_repo.list_unfiled_from_payee_stmt(
        uuid.uuid4(), normalize_vendor(PAYEE), limit=5, lock=lock,
    )
    return str(stmt.compile(dialect=postgresql.dialect()))


class TestLockOrder:
    def test_locked_rows_are_taken_in_id_order(self) -> None:
        sql = _postgres_sql(lock=True)
        outer = sql.rsplit("ORDER BY", 1)[1]

        assert outer.split("FOR UPDATE")[0].strip() == "transactions.id"
        assert "FOR UPDATE OF transactions" in sql

    def test_the_newest_rows_are_chosen_before_they_are_locked(self) -> None:
        sql = _postgres_sql(lock=True)

        assert "transactions.id IN (SELECT transactions.id" in sql
        assert "ORDER BY transactions.transaction_date DESC, transactions.id" in sql
        assert "LIMIT" in sql

    def test_an_unlocked_read_takes_no_lock(self) -> None:
        assert "FOR UPDATE" not in _postgres_sql(lock=False)

    def test_the_locked_rows_are_checked_against_the_conditions_again(self) -> None:
        outer = _postgres_sql(lock=True).split("transactions.id IN (SELECT", 1)[1].split(") AND", 1)[1]

        assert "filed_by_person_at IS NULL" in outer
        assert "deleted_at IS NULL" in outer


class TestWhichRows:
    @pytest.mark.asyncio
    @pytest.mark.parametrize("lock", [False, True])
    async def test_the_newest_rows_come_back_newest_first_either_way(
        self, db: AsyncSession, org: Organization, owner: User, lock: bool,
    ) -> None:
        rows = [_row(org, owner, day) for day in (3, 9, 1, 7)]
        db.add_all(rows)
        await db.commit()

        found = await payee_rule_match_repo.list_unfiled_from_payee(
            db, org.id, normalize_vendor(PAYEE), limit=3, lock=lock,
        )

        assert [row.transaction_date.day for row in found] == [9, 7, 3]

    @pytest.mark.asyncio
    async def test_a_row_a_person_filed_or_deleted_is_left_out(
        self, db: AsyncSession, org: Organization, owner: User,
    ) -> None:
        kept = _row(org, owner, 5)
        filed = _row(org, owner, 6, filed_by_person_at=dt.datetime(2026, 6, 6, tzinfo=dt.timezone.utc))
        deleted = _row(org, owner, 7, deleted_at=dt.datetime(2026, 6, 7, tzinfo=dt.timezone.utc))
        db.add_all([kept, filed, deleted])
        await db.commit()

        found = await payee_rule_match_repo.list_unfiled_from_payee(
            db, org.id, normalize_vendor(PAYEE), limit=10, lock=True,
        )

        assert [row.id for row in found] == [kept.id]
