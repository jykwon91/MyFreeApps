"""Checks that fail a source sync up front, before any list/download/framing work.

A classifier that can't work for any chapter (no API key, a source scope that
can't be used, a key or model Anthropic refuses, before or during the sync) would fail every chapter, so
the sync fails once, with a code the Sources page routes on.
"""
from __future__ import annotations

import logging

import anthropic
from platform_shared.extraction.anthropic_errors import map_anthropic_error
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.source_sync_job_constants import ERROR_CODE_CLASSIFIER_UNAVAILABLE, ERROR_CODE_SCOPE_INVALID
from app.models.game.source import Source
from app.repositories.game.reference_scope_error import ReferenceScopeError
from app.services.classification import classifier_access
from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.classification.classifier_failure_kinds import failure_kind_for
from app.services.classification.reference_scope import validate_source_hints
from app.services.ingestion.classifier_unavailable_error import ClassifierUnavailableError
from app.services.ingestion.sync_stats import SyncStats
from app.services.ingestion.sync_stats_recorder import record_sync_stats

logger = logging.getLogger(__name__)


async def classifier_ready(
    db: AsyncSession,
    source: Source,
    stats: SyncStats,
    *,
    classifier_enabled: bool,
    api_key: str,
    model: str,
) -> bool:
    """False (the sync failed and recorded) when the classifier is on but can't be used.

    Hints and the key are only read when the classifier runs, so check only then.
    A model check that fails for a passing reason (rate limit, outage) lets the
    sync go on: each chapter then handles its own call's failure.
    """
    if not classifier_enabled:
        return True
    if not api_key:
        await fail_classifier_unavailable(db, source, stats, ["missing_api_key"])
        return False
    try:
        await classifier_access.retrieve_model(api_key, model)
    except anthropic.APIError as exc:
        failure = map_anthropic_error(exc, log_prefix="sync_source: classifier model check", logger=logger)
        if failure_kind_for(failure) is ClassifierFailureKind.CONFIG:
            await fail_classifier_unavailable(db, source, stats, [failure.error_type])
            return False
        logger.warning(
            "sync_source: classifier model check failed (not a config fault), sync goes on: "
            "source_id=%s error_type=%s",
            source.id, failure.error_type,
        )
    cfg = source.config_json or {}
    try:
        await validate_source_hints(
            db,
            game_hint=cfg.get("game_hint"),
            map_hint=cfg.get("map_hint"),
            agent_hint=cfg.get("agent_hint"),
        )
    except ReferenceScopeError as exc:
        logger.error(
            "sync_source: source hints unusable, sync aborted before download: "
            "source_id=%s code=%s detail=%s",
            source.id, exc.code, exc,
        )
        stats.error_count += 1
        stats.errors.append(f"{exc.code}: {exc}")
        stats.fail(ERROR_CODE_SCOPE_INVALID, f"The source's classification scope can't be used ({exc.code}): {exc}")
        # Only these failures persist their reasons: chapter-level errors stay counts-only.
        await record_sync_stats(db, source, stats, errors=stats.errors)
        return False
    return True


async def fail_classifier_unavailable(
    db: AsyncSession, source: Source, stats: SyncStats, error_codes: list[str]
) -> None:
    """Fail and record the sync: the classifier can't work (missing or refused key, billing, model)."""
    codes = ", ".join(error_codes) or "unknown"
    logger.error("sync_source: classifier unavailable, sync stopped: source_id=%s error_codes=%s", source.id, codes)
    stats.error_count += 1
    stats.errors.append(f"classifier unavailable: {codes}")
    stats.fail(ERROR_CODE_CLASSIFIER_UNAVAILABLE, f"The lineup classifier can't be used ({codes}).")
    await record_sync_stats(db, source, stats, errors=stats.errors)


async def fail_classifier_stopped(
    db: AsyncSession, source: Source, stats: SyncStats, stopped: ClassifierUnavailableError
) -> None:
    """Fail and record a sync a chapter stopped, counting what the stop did to the abandoned chapters.

    ``run_claimed`` charged or refunded chapters while it settled the stop, after the chapters' own counts were
    added to ``stats``: the net change (``stopped.abandoned_delta``) makes the stored count match the ledger.
    """
    stats.abandoned_count += stopped.abandoned_delta
    await fail_classifier_unavailable(db, source, stats, stopped.error_codes)
