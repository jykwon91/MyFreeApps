"""Per-chapter best-effort post-processors — the tail of ingestion.

Once a chapter has been judged a lineup and its row + classifier suggestions are
committed, the processors in ``CHAPTER_POST_PROCESSORS`` run, in list order, over
the already-on-disk source video:

  1. THROW clip        (``generate_clip_for_lineup``)      -> release_ts/result_ts
  2. LANDING clip      (``generate_landing_clip_for_lineup``, reuses result_ts)
  3. STAND+AIM micro   (``generate_micro_clips_for_lineup``, reuses release_ts)
  4. STAND+LANDING poster stills (``generate_posters_for_lineup``, off the clips)
  5. THROW technique   (``extract_technique_for_lineup``)  -> footer text

Adding a step is one processor function plus one entry in the list.

Every step is independently non-fatal: each generator owns its own one-column
commit in the repo layer, and ``run_chapter_post_processors`` catches whatever a
step raises, logs it at WARNING with the chapter and lineup ids and carries on.
A failure in one step must NEVER roll back the lineup, its classifier
suggestions, or a sibling step's output (this module never touches the session's
transaction). The generators return structured outcomes for expected failures;
the broad catch is defensive against an unexpected bug taking down the ingest.

The sequence reuses the ONE downloaded video for all steps (``_process_video``
deletes it once after every chapter) and passes precomputed throw timings
forward so ingest adds no extra Claude spend beyond the grid classifier.
"""
from __future__ import annotations

import logging
from collections.abc import Sequence
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.game import Game
from app.models.game.utility_type import UtilityType
from app.services.classification.classification_result import ClassificationResult
from app.services.ingestion.chapter_post_process_context import (
    ChapterPostProcessContext,
)
from app.services.ingestion.chapter_post_processor import ChapterPostProcessor
from app.services.ingestion.clip_generator import generate_clip_for_lineup
from app.services.ingestion.landing_clip_generator import (
    generate_landing_clip_for_lineup,
)
from app.services.ingestion.micro_clip_generator import (
    generate_micro_clips_for_lineup,
)
from app.services.ingestion.poster_generator import generate_posters_for_lineup
from app.services.ingestion.technique_extractor import (
    extract_technique_for_lineup,
)

logger = logging.getLogger(__name__)

# Gate shared by the utility and game hints: below it the grid wasn't sure, so a
# hint would mislead more than it helps.
_HINT_MIN_CONFIDENCE = 0.6


async def _resolve_utility_hint(
    db: AsyncSession, result: ClassificationResult
) -> Optional[str]:
    """The grid-classified utility slug, only when the grid was confident.

    The throw-timing prompt keys its RESULT cue on the utility (an expanding
    smoke cloud and a molotov flame look nothing alike). Below the >0.6 gate
    the grid wasn't sure of the utility, so a hint would mislead more than it
    helps — pass none and let the throw-timing call judge unaided.
    """
    if (
        result.suggested_utility_type_id is None
        or result.confidence is None
        or result.confidence <= _HINT_MIN_CONFIDENCE
    ):
        return None
    return (
        await db.execute(
            select(UtilityType.slug).where(
                UtilityType.id == result.suggested_utility_type_id
            )
        )
    ).scalar_one_or_none()


async def _resolve_game_hint(
    db: AsyncSession, result: ClassificationResult
) -> Optional[str]:
    """The grid-classified game slug, only when the grid was confident.

    The throw-technique prompt selects a game-specific vocabulary block (CS2
    mouse buttons vs Valorant ability keys) — passing the wrong game would
    yield a nonsense phrase. Below the same >0.6 gate the utility hint uses,
    the grid wasn't sure of the game, so pass none and let the technique
    prompt determine the game from the HUD itself (its generic block enforces
    the same game-first discipline as the grid classifier).
    """
    if (
        result.suggested_game_id is None
        or result.confidence is None
        or result.confidence <= _HINT_MIN_CONFIDENCE
    ):
        return None
    return (
        await db.execute(
            select(Game.slug).where(Game.id == result.suggested_game_id)
        )
    ).scalar_one_or_none()


def _log_ids(ctx: ChapterPostProcessContext) -> tuple[object, str, int, object]:
    """source_id, video_id, chapter_start, lineup_id — the log context of every step."""
    return (
        ctx.source.id,
        ctx.video_meta.video_id,
        ctx.chapter.start_seconds,
        ctx.lineup.id,
    )


def _reason(skip_reason: Optional[str], error_codes: list[str]) -> str:
    return skip_reason or (",".join(error_codes) or "-")


async def _generate_clip(ctx: ChapterPostProcessContext) -> None:
    # Runs AFTER the row + classifier suggestions are committed, so a clip
    # failure never fails the chapter: the lineup is fully usable from its two
    # stills and a clip is a best-effort enhancement only.
    utility_hint = await _resolve_utility_hint(ctx.db, ctx.result)
    ctx.clip_result = await generate_clip_for_lineup(
        ctx.db,
        ctx.lineup,
        chapter_start=float(ctx.chapter.start_seconds),
        chapter_end=float(ctx.chapter.end_seconds),
        video_path=ctx.video_path,
        utility_hint=utility_hint,
    )
    logger.info(
        "Clip generation (ingest): source_id=%s video_id=%s "
        "chapter_start=%d lineup_id=%s status=%s reason=%s",
        *_log_ids(ctx),
        ctx.clip_result.status,
        _reason(ctx.clip_result.skip_reason, ctx.clip_result.error_codes),
    )


async def _generate_landing_clip(ctx: ChapterPostProcessContext) -> None:
    # Shares the clip step's classifier output: only fires once the clip was
    # generated (its gates cleared and result_ts is known), and passes that
    # result_ts on so no extra Claude call is made. A skipped landing stays NULL
    # and renders the zone-text fallback.
    clip = ctx.clip_result
    if clip is None or clip.status != "generated" or clip.result_ts is None:
        return
    landing = await generate_landing_clip_for_lineup(
        ctx.db,
        ctx.lineup,
        chapter_start=float(ctx.chapter.start_seconds),
        chapter_end=float(ctx.chapter.end_seconds),
        video_path=ctx.video_path,
        precomputed_result_ts=clip.result_ts,
        precomputed_confidence=clip.confidence,
    )
    logger.info(
        "Landing-clip generation (ingest): source_id=%s video_id=%s "
        "chapter_start=%d lineup_id=%s status=%s reason=%s",
        *_log_ids(ctx),
        landing.status,
        _reason(landing.skip_reason, landing.error_codes),
    )


async def _generate_micro_clips(ctx: ChapterPostProcessContext) -> None:
    # BOTH STAND and AIM anchor on release_ts (see micro_clip_generator); it is
    # None when the throw clip skipped or failed, and both sides then skip.
    clip = ctx.clip_result
    release_ts = clip.release_ts if clip and clip.status == "generated" else None
    micro = await generate_micro_clips_for_lineup(
        ctx.db,
        ctx.lineup,
        chapter_start=float(ctx.chapter.start_seconds),
        chapter_end=float(ctx.chapter.end_seconds),
        video_path=ctx.video_path,
        precomputed_release_ts=release_ts,
    )
    logger.info(
        "Micro-clip generation (ingest): source_id=%s video_id=%s "
        "chapter_start=%d lineup_id=%s stand=%s aim=%s",
        *_log_ids(ctx),
        micro.stand_status,
        micro.aim_status,
    )


async def _generate_posters(ctx: ChapterPostProcessContext) -> None:
    # Last-frame WebP stills from the STAND micro-clip and the LANDING clip, so
    # the glance board renders an instant still. Reads those clips' already-
    # uploaded objects, hence it runs after them; no extra Claude call.
    posters = await generate_posters_for_lineup(ctx.db, ctx.lineup)
    logger.info(
        "Poster generation (ingest): source_id=%s video_id=%s "
        "chapter_start=%d lineup_id=%s stand=%s landing=%s",
        *_log_ids(ctx),
        posters.stand_status,
        posters.landing_status,
    )


async def _extract_technique(ctx: ChapterPostProcessContext) -> None:
    # Independent Claude call with its own one-column commit, decoupled from the
    # clip outcome (technique is still produced when the clip was gated off).
    game_slug = await _resolve_game_hint(ctx.db, ctx.result)
    technique = await extract_technique_for_lineup(
        ctx.db,
        ctx.lineup,
        chapter_start=float(ctx.chapter.start_seconds),
        chapter_end=float(ctx.chapter.end_seconds),
        game_slug=game_slug,
        video_path=ctx.video_path,
    )
    logger.info(
        "Technique extraction (ingest): source_id=%s video_id=%s "
        "chapter_start=%d lineup_id=%s status=%s reason=%s",
        *_log_ids(ctx),
        technique.status,
        _reason(technique.skip_reason, technique.error_codes),
    )


# The ONE registry, in run order. Landing reads what the clip step stored on the
# context, and posters read the clips the micro and landing steps uploaded, so
# order matters. A new best-effort generator is one entry here.
CHAPTER_POST_PROCESSORS: tuple[ChapterPostProcessor, ...] = (
    ChapterPostProcessor("Clip generation", _generate_clip),
    ChapterPostProcessor("Landing-clip generation", _generate_landing_clip),
    ChapterPostProcessor("Micro-clip generation", _generate_micro_clips),
    ChapterPostProcessor("Poster generation", _generate_posters),
    ChapterPostProcessor("Technique extraction", _extract_technique),
)


async def run_chapter_post_processors(
    ctx: ChapterPostProcessContext,
    processors: Sequence[ChapterPostProcessor] = CHAPTER_POST_PROCESSORS,
) -> None:
    """Run each processor in order, isolated from the others.

    Called once per accepted-as-lineup chapter, AFTER the row + classifier
    suggestions are committed. Never raises for a processor failure and never
    touches the session's transaction; the generators own their own commits.
    """
    for processor in processors:
        try:
            await processor.run(ctx)
        except Exception as exc:
            logger.warning(
                "%s unexpected error (non-fatal): source_id=%s video_id=%s "
                "chapter_start=%d lineup_id=%s error=%s",
                processor.label, *_log_ids(ctx), str(exc),
                exc_info=True,
            )
