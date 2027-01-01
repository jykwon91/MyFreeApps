import uuid
from collections.abc import Sequence
from datetime import date

from sqlalchemy import Numeric, Row, case, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.booking_statement import BookingStatement
from app.models.transactions.transaction import Transaction


async def create(db: AsyncSession, booking_statement: BookingStatement) -> BookingStatement:
    db.add(booking_statement)
    await db.flush()
    return booking_statement


PAYOUT_COLUMNS = (
    "transaction_id", "property_id", "gross_booking", "net_booking_revenue", "commission",
    "cleaning_fee", "insurance_fee", "net_client_earnings", "funds_due_to_client",
)


async def has_live_transaction(db: AsyncSession, statement: BookingStatement) -> bool:
    """Whether the money for this reservation is in the books: a transaction that isn't deleted."""
    if statement.transaction_id is None:
        return False
    found = await db.scalar(
        select(Transaction.id).where(
            Transaction.id == statement.transaction_id,
            Transaction.organization_id == statement.organization_id,
            Transaction.deleted_at.is_(None),
        )
    )
    return found is not None


async def take_payout(db: AsyncSession, statement: BookingStatement, payout: BookingStatement) -> None:
    """Give a saved reservation the transaction and amounts of ``payout``, which isn't saved itself."""
    for column in PAYOUT_COLUMNS:
        value = getattr(payout, column)
        if value is not None:
            setattr(statement, column, value)
    await db.flush()


async def list_by_transaction(
    db: AsyncSession, transaction_id: uuid.UUID
) -> Sequence[BookingStatement]:
    result = await db.execute(
        select(BookingStatement)
        .where(BookingStatement.transaction_id == transaction_id)
        .order_by(BookingStatement.check_in.asc())
    )
    return result.scalars().all()


async def get_by_id(
    db: AsyncSession, booking_statement_id: uuid.UUID, organization_id: uuid.UUID,
) -> BookingStatement | None:
    result = await db.execute(
        select(BookingStatement).where(
            BookingStatement.id == booking_statement_id,
            BookingStatement.organization_id == organization_id,
        )
    )
    return result.scalar_one_or_none()


async def find_by_res_code(
    db: AsyncSession, organization_id: uuid.UUID, res_code: str
) -> BookingStatement | None:
    result = await db.execute(
        select(BookingStatement).where(
            BookingStatement.organization_id == organization_id,
            BookingStatement.res_code == res_code,
        )
    )
    return result.scalar_one_or_none()


async def list_filtered(
    db: AsyncSession,
    organization_id: uuid.UUID,
    *,
    property_id: uuid.UUID | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    limit: int | None = None,
    offset: int | None = None,
) -> Sequence[BookingStatement]:
    stmt = (
        select(BookingStatement)
        .where(BookingStatement.organization_id == organization_id)
    )

    if property_id is not None:
        stmt = stmt.where(BookingStatement.property_id == property_id)
    if start_date is not None:
        stmt = stmt.where(BookingStatement.check_in >= start_date)
    if end_date is not None:
        stmt = stmt.where(BookingStatement.check_in <= end_date)

    stmt = stmt.order_by(BookingStatement.check_in.desc())

    if offset is not None:
        stmt = stmt.offset(offset)
    if limit is not None:
        stmt = stmt.limit(limit)

    result = await db.execute(stmt)
    return result.scalars().all()


async def occupancy_query(
    db: AsyncSession,
    organization_id: uuid.UUID,
    property_id: uuid.UUID,
    start_date: date,
    end_date: date,
) -> Row | None:
    result = await db.execute(
        select(
            func.sum(BookingStatement.nights).label("total_nights"),
            func.count().label("reservation_count"),
        ).where(
            BookingStatement.organization_id == organization_id,
            BookingStatement.property_id == property_id,
            BookingStatement.check_in >= start_date,
            BookingStatement.check_in <= end_date,
        )
    )
    return result.one_or_none()


async def distinct_platforms_for_year(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
    *,
    excluding_property_ids: Sequence[uuid.UUID] | None = None,
) -> list[str]:
    """Return distinct lowercased platform names for booking statements in a tax year.

    With `excluding_property_ids`, statements must name some other property: one with
    no property can't be said to fall outside the excluded ones.
    """
    stmt = (
        select(func.lower(BookingStatement.platform))
        .where(
            BookingStatement.organization_id == organization_id,
            BookingStatement.check_in >= date(tax_year, 1, 1),
            BookingStatement.check_in <= date(tax_year, 12, 31),
            BookingStatement.platform.isnot(None),
        )
        .group_by(func.lower(BookingStatement.platform))
    )
    if excluding_property_ids is not None:
        stmt = stmt.where(
            BookingStatement.property_id.isnot(None),
            BookingStatement.property_id.not_in(excluding_property_ids),
        )
    result = await db.execute(stmt)
    return [row[0] for row in result.all()]


async def summary_by_property_platform(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
) -> list[Row]:
    """Return (property_id, platform, total_reservations, total_nights, total_gross, total_net)."""
    stmt = (
        select(
            BookingStatement.property_id,
            func.count().label("total_reservations"),
            func.sum(BookingStatement.nights).label("total_nights"),
            func.sum(BookingStatement.gross_booking).label("total_gross"),
            func.sum(BookingStatement.net_client_earnings).label("total_net"),
            BookingStatement.platform,
        )
        .where(
            BookingStatement.organization_id == organization_id,
            func.extract("year", BookingStatement.check_in) == tax_year,
        )
        .group_by(BookingStatement.property_id, BookingStatement.platform)
    )
    result = await db.execute(stmt)
    return result.all()


async def adr_query(
    db: AsyncSession,
    organization_id: uuid.UUID,
    property_id: uuid.UUID,
    start_date: date,
    end_date: date,
) -> Row | None:
    result = await db.execute(
        select(
            func.avg(
                case(
                    (BookingStatement.nights > 0,
                     cast(BookingStatement.net_booking_revenue, Numeric(12, 2)) / BookingStatement.nights),
                    else_=None,
                )
            ).label("average_daily_rate"),
        ).where(
            BookingStatement.organization_id == organization_id,
            BookingStatement.property_id == property_id,
            BookingStatement.check_in >= start_date,
            BookingStatement.check_in <= end_date,
            BookingStatement.net_booking_revenue.isnot(None),
        )
    )
    return result.one_or_none()


async def total_nights_by_property(
    db: AsyncSession,
    organization_id: uuid.UUID,
    tax_year: int,
) -> dict[uuid.UUID, int]:
    """Return {property_id: total_nights} for all properties with booking statements in a tax year."""
    stmt = (
        select(
            BookingStatement.property_id,
            func.sum(BookingStatement.nights).label("total_nights"),
        )
        .where(
            BookingStatement.organization_id == organization_id,
            func.extract("year", BookingStatement.check_in) == tax_year,
        )
        .group_by(BookingStatement.property_id)
    )
    result = await db.execute(stmt)
    return {
        row.property_id: int(row.total_nights)
        for row in result.all()
        if row.total_nights is not None
    }
