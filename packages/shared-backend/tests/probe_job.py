"""A row with the kinds of column the apps' bulk updates filter on."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from tests.probe_base import ProbeBase


class ProbeJob(ProbeBase):
    __tablename__ = "probe_jobs"

    id: Mapped[int] = mapped_column(primary_key=True)
    status: Mapped[str] = mapped_column(String(20), default="running")
    attempts: Mapped[int] = mapped_column(default=0)
    cancelled_at: Mapped[datetime | None]
    updated_at: Mapped[datetime] = mapped_column(
        default=datetime.now, onupdate=datetime.now
    )
