"""What every chapter post-processor is handed."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.lineup import Lineup
from app.models.game.source import Source
from app.services.classification.classification_result import ClassificationResult
from app.services.ingestion.chapter_parser import Chapter
from app.services.ingestion.clip_generation_result import ClipGenerationResult
from app.services.ingestion.youtube_fetcher import VideoMeta


@dataclass
class ChapterPostProcessContext:
    """One accepted chapter, after its lineup row and suggestions are committed.

    ``clip_result`` is the one value a processor passes to a later one: the
    throw-clip processor sets it, the landing and micro-clip processors read it.
    It stays None while the clip processor has not run or raised.
    """

    db: AsyncSession
    lineup: Lineup
    chapter: Chapter
    source: Source
    video_meta: VideoMeta
    video_path: Path
    result: ClassificationResult
    clip_result: ClipGenerationResult | None = None
