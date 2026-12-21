"""Post-parse classification scope guards (defense-in-depth).

Semantic guards that run AFTER the Claude JSON is parsed but BEFORE slug
resolution, enforcing game/map scope on the model's output. Pure functions over
the parsed dict + reference data — no DB, no SDK. Shared by the grid +
single-image entrypoints.

Extracted from the former ``classifier_service.py`` (a utility grab-bag) so the
scope guards have a cohesive home with PUBLIC names. The cross-game
contamination guard (``check_game_map_consistency``), the operator map-scope
hard-lock (``apply_map_hint``), and the operator agent-scope hard-lock
(``apply_agent_hint``) all live here.
"""
from __future__ import annotations

import logging
from typing import Any, Optional

logger = logging.getLogger(__name__)

# A game override or cross-game map is low-trust: knock this off the confidence.
CROSS_GAME_CONFIDENCE_PENALTY = 0.4


def _penalize_confidence(result: dict[str, Any]) -> None:
    raw_conf = result.get("confidence")
    if raw_conf is None:
        return
    try:
        result["confidence"] = max(0.0, float(raw_conf) - CROSS_GAME_CONFIDENCE_PENALTY)
    except (TypeError, ValueError):
        result["confidence"] = 0.0


def check_game_map_consistency(
    parsed: dict[str, Any],
    ref: dict[str, Any],
    failures: list[str],
    codes: Optional[list[str]] = None,
) -> dict[str, Any]:
    """Hard cross-game rejection: returned map_slug MUST belong to returned game_slug.

    This is the all-games (unknown-game / ingest grid) defence. When the
    reference data is game-scoped (known game), this is a redundant belt — the
    slug resolver's game_id-gated queries already make a cross-game resolution
    return zero rows by construction. On the all-games path the resolver alone
    cannot reject it (every game's slugs are valid rows), so this guard makes
    cross-game contamination impossible *before* resolution: if the map slug
    exists in the reference data under a DIFFERENT game than ``game_slug``, the
    map/zone fields are nulled (so they cannot resolve to the wrong game's FKs)
    and a STRUCTURED reject code is emitted (not prose-only).

    Behaviour on mismatch:
      - null out map_slug, target_zone_slug, stand_zone_slug
      - reduce confidence by CROSS_GAME_CONFIDENCE_PENALTY (floor 0.0) — a mismatch is low-trust
      - append a human note to ``failures`` (flows into reasoning)
      - append ``cross_game_rejected:...`` to ``codes`` if provided
        (flows into ClassifyResponse.error_codes — machine-readable)
      - leave game_slug, side, utility_type_slug, aim_anchor_* intact
    """
    game_slug = parsed.get("game_slug")
    map_slug = parsed.get("map_slug")
    if not game_slug or not map_slug:
        return parsed
    map_game_lookup: dict[str, str] = {
        m["slug"]: m["game_slug"] for m in ref.get("maps", [])
    }
    actual_game = map_game_lookup.get(map_slug)
    if actual_game is None:
        return parsed  # slug resolver will catch a truly-absent slug
    if actual_game != game_slug:
        failures.append(
            f"CROSS-GAME MISMATCH: game_slug='{game_slug}' but map_slug='{map_slug}' "
            f"belongs to '{actual_game}' — nulling map/zone fields; confidence reduced"
        )
        if codes is not None:
            codes.append(
                f"cross_game_rejected:map={map_slug}:"
                f"classified={game_slug}:actual={actual_game}"
            )
        result = dict(parsed)
        result["map_slug"] = None
        result["target_zone_slug"] = None
        result["stand_zone_slug"] = None
        _penalize_confidence(result)
        return result
    return parsed


def apply_map_hint(
    parsed: dict[str, Any],
    ref: dict[str, Any],
    map_hint: str,
    failures: list[str],
    codes: Optional[list[str]] = None,
) -> dict[str, Any]:
    """Hard-lock classification to the operator-supplied source map scope.

    The operator scopes a single-map source by setting ``map_hint`` (a map
    slug) in Source.config_json. This is the load-bearing recurrence fix for
    cross-MAP-within-one-game misclassification: a pure-Mirage video whose
    "Catwalk" / "Jungle" / "Ticket" chapter titles led the classifier to guess
    dust2 / ancient (callout names that are more famous on those maps, even
    though all three are also Mirage zones). The prompt-only chapter-title
    consistency nudge proved insufficient on real footage, so this overrides
    Claude's map selection outright.

    Behaviour when ``map_hint`` is a known map:
      - force ``game_slug`` to that map's game and ``map_slug`` to ``map_hint``
      - if Claude returned a DIFFERENT map, emit a structured override code +
        human note (so the override is visible in telemetry, per
        check-third-party-error-codes). The returned zone slugs are KEPT:
        ``resolve_slugs`` scopes zone lookups to the (now-forced) map, so a slug
        that also exists on the hinted map (catwalk, b-site, …) resolves
        correctly, while one that does not (e.g. ancient-only ``a-main``)
        cleanly nulls out for the operator to set during review.

    Returns a COPY (never mutates ``parsed``), matching
    :func:`check_game_map_consistency`. A ``map_hint`` absent from the
    reference data is a no-op with a logged note (defensive — the source
    service validates the slug at write time).
    """
    map_game = {m["slug"]: m["game_slug"] for m in ref.get("maps", [])}
    if map_hint not in map_game:
        failures.append(
            f"map_hint '{map_hint}' not found in reference data — scope not applied"
        )
        return parsed
    result = dict(parsed)
    claude_map = result.get("map_slug")
    if claude_map and claude_map != map_hint:
        failures.append(
            f"MAP-SCOPE OVERRIDE: classifier chose map='{claude_map}' but source is "
            f"scoped to '{map_hint}' — forcing '{map_hint}' (zones re-resolved on it)"
        )
        if codes is not None:
            codes.append(f"map_hint_override:claude={claude_map}:forced={map_hint}")
    claude_game = result.get("game_slug")
    forced_game = map_game[map_hint]
    if claude_game and claude_game != forced_game:
        failures.append(
            f"GAME-SCOPE OVERRIDE: classifier chose game='{claude_game}' but map "
            f"'{map_hint}' belongs to '{forced_game}' — forcing '{forced_game}'; "
            "confidence reduced"
        )
        if codes is not None:
            codes.append(f"game_hint_override:claude={claude_game}:forced={forced_game}")
        _penalize_confidence(result)
    result["game_slug"] = forced_game
    result["map_slug"] = map_hint
    return result


def apply_agent_hint(
    parsed: dict[str, Any],
    ref: dict[str, Any],
    agent_hint: str,
    failures: list[str],
    codes: Optional[list[str]] = None,
) -> dict[str, Any]:
    """Hard-lock the classified utility to the operator-supplied agent scope.

    The operator scopes a single-agent Valorant source by setting ``agent_hint``
    (an agent slug) in Source.config_json. This is the load-bearing recurrence
    fix for cross-AGENT-within-Valorant utility misclassification: PR #950 grew
    the Valorant ability menu from 4 to ~56 with no agent scoping, and a Sova
    recon dart's scan reads enough like a smoke deploy that the classifier
    tagged ~1/3 of a Sova source's lineups as Brimstone ``sky-smoke``. The
    prompt-only scope (``build_reference_text`` agent filter) narrows the menu,
    but ``resolve_slugs`` is game- but NOT agent-scoped — a hallucinated
    off-agent slug (still a valid Valorant utility) would otherwise resolve to
    the wrong agent's FK. This guard makes that impossible post-parse.

    Behaviour when ``agent_hint`` owns at least one ability in the reference
    data and Claude returned a utility that belongs to a DIFFERENT agent:
      - null out ``utility_type_slug`` (we cannot know WHICH of the hinted
        agent's abilities it should be — several per agent — so we leave it for
        operator review rather than guess, mirroring how ``apply_map_hint``
        nulls an unresolvable zone)
      - emit a structured override code + human note (visible in telemetry, per
        rules/check-third-party-error-codes)
      - leave every other field intact

    Returns a COPY (never mutates ``parsed``), matching the sibling guards. An
    ``agent_hint`` that owns no abilities in the reference data (bad slug, or
    agents not yet loaded) is a no-op with a logged note — defensive, and it
    keeps the prompt filter and this guard consistent (both fall back to
    unscoped rather than blanking the utility).
    """
    ability_agent = {
        ut["slug"]: ut.get("agent_slug") for ut in ref.get("utility_types", [])
    }
    if agent_hint not in ability_agent.values():
        failures.append(
            f"agent_hint '{agent_hint}' has no abilities in reference data — "
            "scope not applied"
        )
        return parsed
    ut_slug = parsed.get("utility_type_slug")
    if not ut_slug or ability_agent.get(ut_slug) == agent_hint:
        return parsed
    result = dict(parsed)
    actual_agent = ability_agent.get(ut_slug)
    failures.append(
        f"AGENT-SCOPE OVERRIDE: classifier chose utility='{ut_slug}' "
        f"(agent '{actual_agent}') but source is scoped to agent '{agent_hint}' "
        "— nulling utility_type_slug for operator review"
    )
    if codes is not None:
        codes.append(
            f"agent_hint_override:claude={ut_slug}:"
            f"agent={actual_agent}:scoped={agent_hint}"
        )
    result["utility_type_slug"] = None
    return result


def apply_game_scope(
    parsed: dict[str, Any],
    pinned_game_slug: str,
    failures: list[str],
    codes: Optional[list[str]] = None,
) -> dict[str, Any]:
    """Hard-lock the classified game to the one the operator's hints pin.

    The reference set offered to Claude is already limited to that game, but a
    model that ignores the prompt can still return another game's slug, and
    ``resolve_slugs`` would resolve it (every game's slugs are valid rows).
    Forcing ``game_slug`` makes the downstream map/zone/utility lookups
    game-scoped, so a CS2-pinned source cannot resolve a Valorant zone: a slug
    that does not exist under the pinned game stays unresolved and is reported.

    Returns a COPY, matching the sibling guards.
    """
    claude_game = parsed.get("game_slug")
    if claude_game == pinned_game_slug:
        return parsed
    result = dict(parsed)
    result["game_slug"] = pinned_game_slug
    if claude_game:
        failures.append(
            f"GAME-SCOPE OVERRIDE: classifier chose game='{claude_game}' but source "
            f"is scoped to '{pinned_game_slug}' — forcing '{pinned_game_slug}'; "
            "confidence reduced"
        )
        if codes is not None:
            codes.append(
                f"game_hint_override:claude={claude_game}:forced={pinned_game_slug}"
            )
        _penalize_confidence(result)
    return result


def report_unresolved_slugs(
    slug_codes: list[str],
    ref: dict[str, Any],
    *,
    game_slug: Optional[str],
    context: str,
) -> int:
    """Log and count the slugs the classifier returned that did not resolve.

    ``slug_codes`` is ``resolve_slugs``' structured output (one
    ``unresolved_slug:...`` token per failure). A slug that is not in the
    reference set the model was shown (or a hallucinated one) must never be
    dropped without a trace: this emits one WARNING carrying the game, the
    unresolved codes and how many maps/zones the game offered, and returns the
    count for the caller to put on the result.
    """
    unresolved = [c for c in slug_codes if c.startswith("unresolved_slug:")]
    if unresolved:
        zone_count = sum(len(m["zones"]) for m in ref.get("maps", []))
        logger.warning(
            "classifier returned slugs outside the reference set: %s game=%s "
            "unresolved=%d codes=%s offered_maps=%d offered_zones=%d",
            context, game_slug, len(unresolved), unresolved,
            len(ref.get("maps", [])), zone_count,
        )
    return len(unresolved)
