"""A FastAPI app with only ``POST /errors`` (behind the apps' JSON surrogate middleware), over an in-memory SQLite or a real Postgres."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import httpx
from fastapi import FastAPI, Request
from sqlalchemy import ForeignKey, insert, select
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.pool import StaticPool

from platform_shared.api.client_errors_router import build_client_errors_router
from platform_shared.core.client_error_limits import ClientErrorLimits
from platform_shared.core.json_body_surrogate_middleware import JsonBodySurrogateMiddleware
from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from platform_shared.testing.sqlite_metadata import patch_metadata_for_sqlite

USER_HEADER = "X-Test-User"


class StackBase(DeclarativeBase):
    """SQLite tables: the PostgreSQL types are swapped for portable ones."""


class StackUser(StackBase):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)


class StackReport(ClientErrorReportMixin, StackBase):
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True,
    )


patch_metadata_for_sqlite(StackBase.metadata)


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

    def __init__(self, engine: AsyncEngine, model: type[StackReport] | type[PostgresReport] = StackReport) -> None:
        self.engine = engine
        self.model = model
        self.sessions = async_sessionmaker(engine, expire_on_commit=False)
        self.limits = ClientErrorLimits()
        app = FastAPI()
        app.add_middleware(JsonBodySurrogateMiddleware)
        app.include_router(
            build_client_errors_router(
                current_user_optional=self._current_user_optional,
                get_db=self.get_db,
                unit_of_work_factory=self.unit_of_work,
                report_model=model,
                limits=self.limits,
            )
        )
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")

    @staticmethod
    async def _current_user_optional(request: Request) -> _Reporter | None:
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
