"""Repository for the two-stage-scoring prefilter (PR 4b).

Per the layered-architecture rule (``apps/myjobhunter/CLAUDE.md``):
routes never touch the ORM, services orchestrate, repositories return
ORM rows. ``discovery_prefilter_service`` orchestrates the
embedding-vs-FIFO branch; this module owns the SQL.

The ``embedding`` branch uses pgvector's cosine-distance operator
``<=>`` and sets ``ivfflat.probes`` to every list of
``ix_discovered_jobs_embedding`` (added in PR 4a), so its result is exact
whichever plan the planner picks. With every list probed it normally prefers
``ix_discovered_user_id`` plus a Sort over the vector index. The FIFO branch is used when the user has
no profile embedding yet — order by ``discovered_at DESC`` so the
operator at least scores their freshest postings while the profile
ripens.

Every query filters with ``discovered_state_predicate("inbox")`` — the rows
the operator can see and has not triaged (not dismissed / saved / promoted,
not expired, not past ``source_expires_at``) — plus ``score IS NULL`` and, on
the embedding-ranked branch, an additional ``embedding IS NOT NULL`` filter
(we can't compute cosine distance against a NULL vector).
"""
from __future__ import annotations

import uuid

from sqlalchemy import Select, desc, exists, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.pgvector_constants import IVFFLAT_LISTS
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.profile.profile import Profile
from app.repositories.discovery.discovery_inbox_repository import discovered_state_predicate


async def probe_every_ivfflat_list(db: AsyncSession) -> None:
    """Make this transaction's ivfflat searches exact.

    ivfflat is approximate: by default (``ivfflat.probes = 1``) it searches one
    list and applies the WHERE to that list's rows only, so a filtered query
    returns neither the true nearest rows nor a full ``LIMIT`` (6 of 20 on 5,000
    rows with 10% active). Probing all lists makes the result exact; at the
    table sizes here (hundreds to a few thousand rows per user) that is cheap.
    ``set_config(..., true)`` is ``SET LOCAL`` (reset when the transaction ends)
    and, unlike ``SET``, takes a bind parameter.
    """
    await db.execute(
        text("SELECT set_config('ivfflat.probes', :probes, true)"),
        {"probes": str(IVFFLAT_LISTS)},
    )


def ranked_unscored_statement(
    user_id: uuid.UUID, profile_embedding: list[float], top_n: int,
) -> Select[tuple[DiscoveredJob]]:
    """The ranked prefilter query (public so tests can EXPLAIN the real statement).

    Ordered by distance alone: a second sort key (an ``id`` tiebreak) cannot be
    served by the vector index, so the planner would stop using it.
    """
    return (
        select(DiscoveredJob)
        .where(
            DiscoveredJob.user_id == user_id,
            *discovered_state_predicate("inbox"),
            DiscoveredJob.score.is_(None),
            DiscoveredJob.embedding.isnot(None),
        )
        .order_by(DiscoveredJob.embedding.cosine_distance(profile_embedding))
        .limit(top_n)
    )


async def list_unscored_with_embedding_ranked(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    profile_embedding: list[float],
    top_n: int,
) -> list[DiscoveredJob]:
    """Return up to ``top_n`` unscored postings ranked by cosine similarity.

    Uses pgvector's ``<=>`` cosine-distance operator (smaller = more
    similar). The ``embedding IS NOT NULL`` filter is required: ``<=>``
    on a NULL vector evaluates to NULL and would silently exclude rows
    via the ORDER BY; making the filter explicit also lets the planner
    use the partial index where it exists.

    Filters:
        ``user_id`` matches (tenant scoping — mandatory)
        the inbox predicate — not dismissed / saved / promoted, and still
        active (``expired_at IS NULL`` and ``source_expires_at`` unset or
        in the future). Applied in the query, before the ``LIMIT``, so a
        full ``top_n`` of active rows comes back whenever that many exist.
        ``score IS NULL`` — not yet scored (this pass produces a score)
        ``embedding IS NOT NULL`` — needed for the cosine ranking
    """
    await probe_every_ivfflat_list(db)
    stmt = ranked_unscored_statement(user_id, profile_embedding, top_n)
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def list_unscored_fifo_fallback(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    top_n: int,
) -> list[DiscoveredJob]:
    """Return up to ``top_n`` unscored postings ordered by ``discovered_at DESC``.

    Used when the user does NOT have a profile embedding yet (newly
    onboarded operator hasn't filled in skills / work history / resume
    yet). Without an embedding to rank against, falling back to FIFO
    means the operator at least gets *some* scoring on their freshest
    postings while their profile ripens.

    No ``embedding IS NOT NULL`` filter here — a posting without an
    embedding is still a valid scoring candidate when we have nothing
    to rank against.
    """
    stmt = (
        select(DiscoveredJob)
        .where(
            DiscoveredJob.user_id == user_id,
            *discovered_state_predicate("inbox"),
            DiscoveredJob.score.is_(None),
        )
        .order_by(desc(DiscoveredJob.discovered_at))
        .limit(top_n)
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def count_unscored_with_embedding(
    db: AsyncSession, user_id: uuid.UUID,
) -> int:
    """Return the number of eligible unscored postings that have an embedding.

    Used by the prefilter service for the Sentry breadcrumb so the
    operator can see ``prefilter_eligible_count`` vs
    ``prefilter_returned_count`` on every score pass. Cheap count —
    one scalar query, indexed on ``user_id`` + the partial
    ``ix_discovered_score_pending``.
    """
    stmt = select(func.count(DiscoveredJob.id)).where(
        DiscoveredJob.user_id == user_id,
        *discovered_state_predicate("inbox"),
        DiscoveredJob.score.is_(None),
        DiscoveredJob.embedding.isnot(None),
    )
    result = await db.execute(stmt)
    return int(result.scalar_one() or 0)


async def get_profile_embedding(
    db: AsyncSession, user_id: uuid.UUID,
) -> list[float] | None:
    """Return the user's profile embedding vector, or None if absent.

    Returns the raw vector (not the Profile row) — the prefilter service
    only needs the vector for the cosine query. Returns None when the
    profile row doesn't exist OR when it exists but ``embedding IS NULL``
    (e.g., the operator hasn't filled in skills / work history yet).
    """
    stmt = select(Profile.embedding).where(Profile.user_id == user_id)
    result = await db.execute(stmt)
    row = result.scalar_one_or_none()
    if row is None:
        return None
    # pgvector returns numpy arrays; coerce to list[float] so callers
    # don't have to import numpy.
    return list(row)


async def is_still_scorable(
    db: AsyncSession, user_id: uuid.UUID, job_id: uuid.UUID,
) -> bool:
    """Whether the posting is still an active, untriaged, unscored inbox row.

    Re-checked right before a score is reserved: a posting can expire,
    or be dismissed / saved / promoted / scored, between the prefilter
    read and its turn in the loop.
    """
    stmt = select(
        exists().where(
            DiscoveredJob.id == job_id,
            DiscoveredJob.user_id == user_id,
            DiscoveredJob.score.is_(None),
            *discovered_state_predicate("inbox"),
        ),
    )
    return bool((await db.execute(stmt)).scalar_one())
