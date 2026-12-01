"""A FastAPI app with only ``POST /errors`` (behind the apps' JSON surrogate middleware), over an in-memory SQLite or a real Postgres."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Iterator, Sequence
from contextlib import asynccontextmanager, contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import FastAPI, Request
from sqlalchemy import DateTime, Dialect, ForeignKey, event, insert, select
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.pool import StaticPool
from sqlalchemy.types import TypeDecorator

from platform_shared.api.client_errors_router import build_client_errors_router
from platform_shared.core.client_error_limits import ClientErrorLimits
from platform_shared.core.json_body_surrogate_middleware import JsonBodySurrogateMiddleware
from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from platform_shared.schemas.client_error.client_error_report_create import ClientErrorReportCreate
from platform_shared.services.client_error_report_service import record_client_error
from platform_shared.testing.sqlite_metadata import patch_metadata_for_sqlite

USER_HEADER = "X-Test-User"
# The app's website, the only origin a browser may send reports from.
ALLOWED_ORIGIN = "https://app.example.org"


class StackBase(DeclarativeBase):
    """SQLite tables: the PostgreSQL types are swapped for portable ones."""


class StackUser(StackBase):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)


class StackReport(ClientErrorReportMixin, StackBase):
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True,
    )


class _UtcDateTime(TypeDecorator[datetime]):
    """A zoned timestamp SQLite hands back in UTC, as Postgres's ``timestamptz`` does: SQLite keeps no zone."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        return None if value is None else value.astimezone(timezone.utc).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect: Dialect) -> datetime | None:
        return None if value is None else value.replace(tzinfo=timezone.utc)


def _zoned_timestamps_in_utc(base: type[DeclarativeBase]) -> None:
    for table in base.metadata.tables.values():
        for column in table.columns:
            if isinstance(column.type, DateTime) and column.type.timezone:
                column.type = _UtcDateTime()


patch_metadata_for_sqlite(StackBase.metadata)
_zoned_timestamps_in_utc(StackBase)


class PostgresBase(DeclarativeBase):
    """The same tables with their PostgreSQL types."""


class PostgresUser(PostgresBase):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)


class PostgresReport(ClientErrorReportMixin, PostgresBase):
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True,
    )


@dataclass(frozen=True)
class _Reporter:
    id: uuid.UUID


def sqlite_engine() -> AsyncEngine:
    return create_async_engine(
        "sqlite+aiosqlite:///:memory:", poolclass=StaticPool, connect_args={"check_same_thread": False},
    )


class ClientErrorsStack:
    """The router over ``engine``. ``X-Test-User: <uuid>`` signs the request in."""

    def __init__(
        self,
        engine: AsyncEngine,
        model: type[StackReport] | type[PostgresReport] = StackReport,
        *,
        strict_content_type: bool = True,
    ) -> None:
        """``strict_content_type=False`` reads a body with no ``Content-Type`` as JSON, as FastAPI did before the option."""
        self.engine = engine
        self.model = model
        self.sessions = async_sessionmaker(engine, expire_on_commit=False)
        self.limits = ClientErrorLimits()
        # How many times the route asked who is signed in.
        self.sign_in_lookups = 0
        app = FastAPI(strict_content_type=strict_content_type)
        app.add_middleware(JsonBodySurrogateMiddleware, strict_content_type=strict_content_type)
        app.include_router(
            build_client_errors_router(
                current_user_optional=self._current_user_optional,
                get_db=self.get_db,
                unit_of_work_factory=self.unit_of_work,
                report_model=model,
                limits=self.limits,
                allowed_origins=[ALLOWED_ORIGIN],
            )
        )
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")

    async def _current_user_optional(self, request: Request) -> _Reporter | None:
        self.sign_in_lookups += 1
        raw = request.headers.get(USER_HEADER)
        return _Reporter(id=uuid.UUID(raw)) if raw else None

    async def get_db(self) -> AsyncIterator[AsyncSession]:
        async with self.sessions() as session:
            yield session

    @asynccontextmanager
    async def unit_of_work(self) -> AsyncIterator[AsyncSession]:
        async with self.sessions() as session:
            async with session.begin():
                yield session

    @contextmanager
    def database_work(self) -> Iterator[list[str]]:
        """Every connection checked out of the pool, and every statement sent, while open."""
        work: list[str] = []

        def on_checkout(_dbapi_connection: Any, _record: Any, _proxy: Any) -> None:
            work.append("checkout")

        def on_statement(_conn: Any, _cursor: Any, statement: str, _parameters: Any, _context: Any, _many: bool) -> None:
            work.append(statement)

        engine = self.engine.sync_engine
        event.listen(engine, "checkout", on_checkout)
        event.listen(engine, "before_cursor_execute", on_statement)
        try:
            yield work
        finally:
            event.remove(engine, "checkout", on_checkout)
            event.remove(engine, "before_cursor_execute", on_statement)

    async def record_at(self, now: datetime, *, user_id: uuid.UUID | None = None) -> uuid.UUID | None:
        """One report straight through the service as if it were ``now``, charging no sender."""
        return await record_client_error(
            unit_of_work_factory=self.unit_of_work,
            report_model=self.model,
            report=ClientErrorReportCreate.model_validate(report_body()),
            user_id=user_id,
            limits=self.limits,
            charge_sender=lambda: None,
            now=now,
        )

    async def reports(self) -> list[ClientErrorReportMixin]:
        async with self.sessions() as session:
            return list((await session.execute(select(self.model).order_by(self.model.created_at))).scalars())

    async def add_report(self, *, created_at: datetime, user_id: uuid.UUID | None = None) -> None:
        await self.add_reports([created_at], user_id=user_id)

    async def add_reports(self, created: Sequence[datetime], *, user_id: uuid.UUID | None = None) -> None:
        """Stored reports with message "old", signed out unless ``user_id`` is given.

        SQLite doesn't enforce the users foreign key; on Postgres, ``add_user`` first.
        """
        rows = [
            {
                "id": uuid.uuid4(),
                "platform": "ios",
                "kind": "handled",
                "message": "old",
                "tags": {},
                "created_at": at,
                "user_id": user_id,
            }
            for at in created
        ]
        async with self.unit_of_work() as session:
            await session.execute(insert(self.model), rows)

    async def add_user(self) -> uuid.UUID:
        user_id = uuid.uuid4()
        async with self.unit_of_work() as session:
            await session.execute(insert(self.model.metadata.tables["users"]).values(id=user_id))
        return user_id

    async def close(self) -> None:
        await self.client.aclose()
        await self.engine.dispose()


def report_body(**overrides: Any) -> dict[str, Any]:
    return {
        "platform": "android",
        "kind": "handled",
        "message": "Turnstile error 300030",
        "app_version": "1.4.2",
        "screen": "/register",
        "error_code": "300030",
        "tags": {"provider": "turnstile", "os_version": "15"},
        **overrides,
    }
