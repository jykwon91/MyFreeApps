"""The shape of one best-effort step that runs after a chapter's lineup is saved."""
from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass

from app.services.ingestion.chapter_post_process_context import (
    ChapterPostProcessContext,
)


@dataclass(frozen=True)
class ChapterPostProcessor:
    """A named step; ``label`` is how a failure of it reads in the log."""

    label: str
    run: Callable[[ChapterPostProcessContext], Awaitable[None]]
