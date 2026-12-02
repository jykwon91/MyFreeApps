"""Marking a personal transfer takes every row lock before it touches the sender row, on the real database.

Marking used to lock the payment, remember the sender, then lock the sender's
other open payments, so two writers could each hold what the other wanted and
Postgres aborted one of them with a deadlock (a 500). It also reached the tax
returns before the sender row, the opposite of unmark and confirm. Every writer
now takes transaction rows, then the sender row, then tax returns. SQLite
ignores ``FOR UPDATE`` and has no concurrent writers, so this needs Postgres:
``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated with
``alembic upgrade head``. Skipped otherwise. Rows are committed, so
everything is deleted again at the end.

The tests fix the interleaving instead of racing. All but the tenant-confirmation
test pause the mark just before it remembers the sender, where the old orders were
exposed; that one holds a row from a second session instead.
"""
import asyncio
import contextlib
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from contextlib import asynccontextmanager, contextmanager
from datetime import date
from decimal import Decimal
from unittest.mock import patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.tax.tax_return import TaxReturn
from app.models.transactions.personal_transfer_sender import PersonalTransferSender
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import attribution_repo, personal_transfer_sender_repo, transaction_repo
from app.schemas.transactions.personal_transfer_mark_result import PersonalTransferMarkResult
from app.services.transactions import personal_transfer_service
from tests.transaction_postgres_support import POSTGRES_URL, Workspace, open_workspace, requires_postgres

pytestmark = requires_postgres

_REMEMBER = "app.repositories.transactions.personal_transfer_sender_repo.remember"
_DELETE_IDS = "app.repositories.transactions.personal_transfer_sender_repo.delete_ids"
_SENDER = "Dao Nguyen"
# Long enough for a writer queued behind a lock to be seen waiting, short next to the 1 s
# Postgres waits before it checks for a deadlock.
_WAIT = 0.6

Remember = Callable[..., Awaitable[PersonalTransferSender]]


@pytest_asyncio.fixture()
async def workspace() -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        yield ws


@pytest.fixture(autouse=True)
def _service_uses_the_workspace(workspace: Workspace) -> Iterator[None]:
    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        async with workspace.sessions() as db, db.begin():
            yield db

    with patch("app.services.transactions.personal_transfer_service.unit_of_work", _unit_of_work):
        yield


async def _open_payments(ws: Workspace, count: int, *, payer: str = _SENDER) -> list[uuid.UUID]:
    """Commit ``count`` unreviewed payments from one sender, each with its Payment Review card, sorted by id."""
    ids = sorted(uuid.uuid4() for _ in range(count))
    async with ws.sessions() as db, db.begin():
        db.add_all(
            Transaction(
                id=txn_id, organization_id=ws.org_id, user_id=ws.user_id, transaction_date=date(2026, 11, 1),
                tax_year=2026, amount=Decimal("384.75"), transaction_type="income", category="uncategorized",
                status="unverified", is_manual=False, payer_name=payer,
            )
            for txn_id in ids
        )
        await db.flush()
        for txn_id in ids:
            await attribution_repo.create(
                db, user_id=ws.user_id, organization_id=ws.org_id, transaction_id=txn_id,
                proposed_applicant_id=None, confidence="unmatched",
            )
    return ids


async def _mark(ws: Workspace, transaction_id: uuid.UUID) -> PersonalTransferMarkResult:
    return await personal_transfer_service.mark(
        transaction_id=transaction_id, organization_id=ws.org_id, user_id=ws.user_id,
    )


async def _txn(ws: Workspace, transaction_id: uuid.UUID) -> Transaction:
    async with ws.sessions() as db:
        return (await db.execute(select(Transaction).where(Transaction.id == transaction_id))).scalar_one()


async def _card_status(ws: Workspace, transaction_id: uuid.UUID) -> str:
    async with ws.sessions() as db:
        return (await db.execute(
            select(RentAttributionReviewQueue.status).where(RentAttributionReviewQueue.transaction_id == transaction_id)
        )).scalar_one()


async def _sender_count(ws: Workspace) -> int:
    async with ws.sessions() as db:
        return len(await personal_transfer_sender_repo.list_for_organization(db, ws.org_id))


@asynccontextmanager
async def _before_remembering(hold: Callable[[], Awaitable[None]]) -> AsyncIterator[None]:
    """Run ``hold`` each time a mark is about to remember its sender: the point the old order was exposed at."""
    real: Remember = personal_transfer_sender_repo.remember

    async def remember(*args: object, **kwargs: object) -> PersonalTransferSender:
        await hold()
        return await real(*args, **kwargs)  # type: ignore[arg-type]

    with patch(_REMEMBER, remember):
        yield


@contextmanager
def _after_forgetting_senders(notify: Callable[[], None]) -> Iterator[None]:
    """Call ``notify`` once a writer has deleted remembered senders, still inside its transaction."""
    real = personal_transfer_sender_repo.delete_ids

    async def delete_ids(*args: object, **kwargs: object) -> int:
        deleted = await real(*args, **kwargs)  # type: ignore[arg-type]
        notify()
        return deleted

    with patch(_DELETE_IDS, delete_ids):
        yield


@pytest.mark.asyncio
async def test_two_marks_of_one_sender_at_once_both_finish(workspace: Workspace) -> None:
    """Quick taps on two cards from one sender: each mark held its card while the other held the sender row."""
    first, second = await _open_payments(workspace, 2)
    arrived = 0
    both_here = asyncio.Event()

    async def rendezvous() -> None:
        # Both marks meet here when each holds only what it needs to get this far. A mark that
        # already holds both cards leaves the other queued behind it, so it stops waiting.
        nonlocal arrived
        arrived += 1
        if arrived == 2:
            both_here.set()
        with contextlib.suppress(TimeoutError):
            await asyncio.wait_for(both_here.wait(), timeout=_WAIT)

    async with _before_remembering(rendezvous):
        results = await asyncio.wait_for(asyncio.gather(_mark(workspace, first), _mark(workspace, second)), timeout=20)

    assert sum(r.also_cleared for r in results) == 1
    for txn_id in (first, second):
        assert (await _txn(workspace, txn_id)).status == "personal_transfer"
        assert await _card_status(workspace, txn_id) == "personal"
    assert await _sender_count(workspace) == 1


@pytest.mark.asyncio
async def test_a_mark_does_not_deadlock_with_a_merge_locking_two_rows_together(workspace: Workspace) -> None:
    """A merge or keep locks both rows in id order; the mark of the higher one must not take the lower afterwards."""
    lower, higher = await _open_payments(workspace, 2)
    mark_holds_a_row = asyncio.Event()

    async def merge_locks_both_rows() -> None:
        await mark_holds_a_row.wait()
        async with workspace.sessions() as db, db.begin():
            await transaction_repo.lock_live_transactions(db, [lower, higher], workspace.org_id)

    async def pause_so_the_merge_starts() -> None:
        mark_holds_a_row.set()
        await asyncio.sleep(_WAIT)

    async with _before_remembering(pause_so_the_merge_starts):
        result, _ = await asyncio.wait_for(
            asyncio.gather(_mark(workspace, higher), merge_locks_both_rows()), timeout=20,
        )

    assert result.also_cleared == 1
    assert (await _txn(workspace, lower)).status == "personal_transfer"
    assert (await _txn(workspace, higher)).status == "personal_transfer"


@pytest.mark.asyncio
async def test_a_payment_confirmed_to_a_tenant_during_a_mark_is_not_overwritten(workspace: Workspace) -> None:
    """The sender's other card is confirmed to a tenant while the mark waits for its row."""
    marked, confirmed = await _open_payments(workspace, 2)
    tenant_id = uuid.uuid4()
    async with workspace.sessions() as db, db.begin():
        db.add(Applicant(
            id=tenant_id, organization_id=workspace.org_id, user_id=workspace.user_id,
            stage="lease_signed", legal_name=_SENDER,
        ))

    async with workspace.sessions() as confirmer, confirmer.begin():
        [row] = await transaction_repo.lock_live_transactions(confirmer, [confirmed], workspace.org_id)
        row.applicant_id = tenant_id
        row.status = "approved"
        await attribution_repo.resolve_pending_for_transaction(
            confirmer, transaction_id=confirmed, organization_id=workspace.org_id, status="confirmed",
        )
        await confirmer.flush()

        mark = asyncio.create_task(_mark(workspace, marked))
        _, still_waiting = await asyncio.wait({mark}, timeout=_WAIT)
        assert still_waiting, "the mark should wait for the row the confirmation holds"
    result = await asyncio.wait_for(mark, timeout=10)

    assert result.also_cleared == 0
    kept = await _txn(workspace, confirmed)
    assert (kept.status, kept.applicant_id) == ("approved", tenant_id)
    assert await _card_status(workspace, confirmed) == "confirmed"
    assert (await _txn(workspace, marked)).status == "personal_transfer"


@pytest.mark.asyncio
async def test_a_mark_does_not_deadlock_with_an_unmark_that_forgets_the_sender(workspace: Workspace) -> None:
    """Unmark reaches the sender row before the tax returns, so mark must too.

    The mark holds an unfiled return it just flagged while the unmark holds the sender
    it just forgot: each would wait for the other.
    """
    marked, unmarked = uuid.uuid4(), uuid.uuid4()
    async with workspace.sessions() as db, db.begin():
        db.add(TaxReturn(organization_id=workspace.org_id, tax_year=2026, needs_recompute=False))
        for txn_id, status in ((marked, "approved"), (unmarked, "personal_transfer")):
            db.add(Transaction(
                id=txn_id, organization_id=workspace.org_id, user_id=workspace.user_id,
                transaction_date=date(2026, 11, 1), tax_year=2026, amount=Decimal("50"),
                transaction_type="income", category="uncategorized", status=status,
                status_before_personal_transfer="approved" if status == "personal_transfer" else None,
                is_manual=True, payer_name=_SENDER, tax_relevant=True,
            ))
        await db.flush()
        await personal_transfer_sender_repo.remember(
            db, organization_id=workspace.org_id, created_by_user_id=workspace.user_id,
            payer_name=_SENDER, payer_handle=None,
        )

    mark_is_midway = asyncio.Event()
    unmark_forgot_the_sender = asyncio.Event()

    async def hold_the_mark() -> None:
        mark_is_midway.set()
        await unmark_forgot_the_sender.wait()

    async def unmark_and_forget() -> None:
        await mark_is_midway.wait()
        await personal_transfer_service.unmark(
            transaction_id=unmarked, organization_id=workspace.org_id, forget_sender=True,
        )

    async with _before_remembering(hold_the_mark):
        with _after_forgetting_senders(unmark_forgot_the_sender.set):
            await asyncio.wait_for(asyncio.gather(_mark(workspace, marked), unmark_and_forget()), timeout=20)

    assert (await _txn(workspace, marked)).status == "personal_transfer"
    assert (await _txn(workspace, unmarked)).status == "approved"
