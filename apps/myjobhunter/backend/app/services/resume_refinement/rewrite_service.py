"""Rewrite service — fires once per target during the iteration loop.

Given (a) the full resume markdown for context, (b) one target from
the critique pass, and (c) optional user hint, asks Claude for ONE
rewrite or ONE clarifying question. The hallucination guard then
verifies that any proposal stays within the bounds of the source.
"""
from __future__ import annotations

import json
import logging
import uuid

from app.core.claude_retry_policy import ClaudeRetryPolicy
from app.services.ai_usage.ai_budget import AiBudget
from app.services.extraction.claude_service import call_claude_with_meta
from app.services.extraction.prompts.resume_rewrite_prompt import (
    RESUME_REWRITE_PROMPT,
)
from app.services.resume_refinement.hallucination_guard import check_proposal

logger = logging.getLogger(__name__)


async def run_rewrite(
    *,
    resume_markdown: str,
    target: dict,
    hint: str | None,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    retry_policy: ClaudeRetryPolicy,
    budget: AiBudget,
    prior_context: list[dict] | None = None,
    confirmed_facts: list[str] | None = None,
    prior_flag_count: int = 0,
) -> dict:
    """Run one rewrite pass.

    Args:
        resume_markdown: The current resume draft (full context).
        target: One element from ``improvement_targets``.
        hint: Optional user nudge for THIS regeneration ("more concise",
            "emphasize technical leadership"). None for the first
            proposal. Distinct from ``prior_context`` — the hint is the
            user's intent for THIS turn; ``prior_context`` is the
            session-level history of stated preferences.
        user_id: Scopes the extraction_log row.
        session_id: Used as ``context_id``.
        retry_policy: ``REQUEST_PATH_CLAUDE_RETRY`` for a turn the user is
            waiting on, ``WORKER_CLAUDE_RETRY`` during preparation.
        budget: The turn's TURN charge, or the preparation's allowance.
        prior_context: Optional list of previous-turn distillations for
            session-level memory. Each entry is
            ``{"kind": str, "section": str | None, "text": str}``.
            Passed straight into the user content as a "Prior
            conversation" block so Claude can honour user-stated
            constraints across targets (e.g. "keep it to one page",
            "I left X out for length").
        confirmed_facts: Session-level allowlist of facts the user has
            explicitly confirmed. Passed into the hallucination guard so
            a confirmed fact is never re-flagged — without it, answering
            the guard's clarify question could never unblock the loop.
        prior_flag_count: How many times the guard has already flagged a
            proposal for THIS target. On a repeat flag the clarify copy
            stops re-asking the same question and points the user at the
            explicit "Use it anyway" confirmation instead.

    Returns:
        Dict with shape:
        - ``kind``: 'proposal' or 'clarify'
        - ``rewritten_text``: str | None  (when kind=proposal)
        - ``rationale``: str | None       (when kind=proposal)
        - ``question``: str | None        (when kind=clarify)
        - ``hallucination_flagged``: list[str]  (empty when guard passed)
        - ``input_tokens``: int
        - ``output_tokens``: int
        - ``cost_usd``: Decimal

        When the hallucination guard fails, ``kind`` is downgraded to
        ``'clarify'`` and ``question`` describes what fact the user
        should provide. The original proposal is returned in
        ``rewritten_text`` for traceability but should NOT be applied
        to the draft.
    """
    user_content = _build_user_content(resume_markdown, target, hint, prior_context)

    result = await call_claude_with_meta(
        system_prompt=RESUME_REWRITE_PROMPT,
        user_content=user_content,
        context_type="resume_rewrite",
        user_id=user_id,
        retry_policy=retry_policy,
        budget=budget,
        context_id=session_id,
    )

    parsed = result["parsed"]
    kind = (parsed.get("kind") or "").strip()

    response: dict = {
        "kind": "clarify",
        "rewritten_text": None,
        "rationale": None,
        "question": None,
        "hallucination_flagged": [],
        "input_tokens": result["input_tokens"],
        "output_tokens": result["output_tokens"],
        "cost_usd": result["cost_usd"],
    }

    if kind == "proposal":
        rewritten = (parsed.get("rewritten_text") or "").strip()
        rationale = (parsed.get("rationale") or "").strip() or None

        flagged = check_proposal(
            proposed=rewritten,
            source=resume_markdown,
            confirmed_facts=confirmed_facts,
        )
        if flagged:
            # Counts only: the terms are the resume's own numbers and names, and this line reaches Sentry.
            logger.warning(
                "Hallucination guard flagged %d term(s) in a proposal for session %s (prior flags for target: %d)",
                len(flagged),
                session_id,
                prior_flag_count,
            )
            response.update(
                kind="clarify",
                rewritten_text=rewritten,
                rationale=rationale,
                question=_clarify_for_hallucination(
                    flagged, repeat=prior_flag_count >= 1,
                ),
                hallucination_flagged=flagged,
            )
            return response

        response.update(
            kind="proposal",
            rewritten_text=rewritten,
            rationale=rationale,
        )
        return response

    if kind == "clarify":
        response["question"] = (parsed.get("question") or "").strip() or (
            "Could you give me more detail about this section so I can rewrite it accurately?"
        )
        return response

    # Unknown kind — treat as clarification request to keep the loop safe.
    # The kind is model output: log its type, never its text.
    logger.warning(
        "Rewrite returned an unrecognised kind (%s) for session %s; treating as clarify.",
        type(kind).__name__,
        session_id,
    )
    response["question"] = (
        "I'm not sure how to rephrase this without more detail. "
        "Could you tell me more about what you want to emphasize?"
    )
    return response


def _build_user_content(
    resume_markdown: str,
    target: dict,
    hint: str | None,
    prior_context: list[dict] | None = None,
) -> str:
    target_blob = json.dumps(
        {
            "section": target.get("section"),
            "current_text": target.get("current_text"),
            "improvement_type": target.get("improvement_type"),
            "severity": target.get("severity"),
            "notes": target.get("notes"),
        },
        indent=2,
    )

    parts: list[str] = []
    if prior_context:
        rendered = _render_prior_context(prior_context)
        if rendered:
            parts.extend([
                "Prior conversation in this refinement session "
                "(oldest first — apply any user-stated constraints to this rewrite):",
                "",
                rendered,
                "",
                "----",
                "",
            ])

    parts.extend([
        "Resume markdown (full context):",
        "",
        resume_markdown,
        "",
        "----",
        "",
        "Target to rewrite:",
        "",
        target_blob,
    ])
    if hint:
        parts.extend(["", "----", "", f"User hint for the regeneration: {hint}"])
    return "\n".join(parts)


def _render_prior_context(entries: list[dict]) -> str:
    lines: list[str] = []
    for entry in entries:
        kind = entry.get("kind", "")
        section = entry.get("section") or "(general)"
        text = (entry.get("text") or "").strip()
        if not text:
            continue
        lines.append(f"- [{kind}] for {section}: {text}")
    return "\n".join(lines)


def _clarify_for_hallucination(missing: list[str], *, repeat: bool = False) -> str:
    """Build a user-facing clarification question from the flagged facts.

    ``repeat=True`` means the guard already flagged this target before —
    re-asking the identical question would loop, so the copy points at
    the explicit "Use it anyway" confirmation instead.
    """
    preview = ", ".join(missing[:3])
    if repeat:
        return (
            "I still can't verify these details against your resume "
            f"({preview}). If they're accurate, choose \"Use it anyway\" "
            "below to apply the rewrite as-is — or tell me what to change."
        )
    return (
        "I almost added some details that aren't in your resume "
        f"({preview}). Could you confirm those, or tell me what's accurate "
        "so I can rewrite this without inventing facts?"
    )
