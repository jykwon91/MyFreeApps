import uuid
from dataclasses import dataclass

from app.core.ai_quota_constants import BackgroundAiJob


@dataclass(frozen=True)
class BackgroundAllowance:
    """Leave for one background job to call Claude for one user, and only for that job's calls.

    Minted only by ``ai_access_service.background_allowance`` (access re-checked right before the
    job's Claude calls; never for discovery scoring) and ``ai_quota_service.reserve_discovery_posting``
    (one posting reserved, the only source of a discovery scoring allowance);
    ``tests/test_ai_budget_tokens.py`` fails a construction anywhere else in ``app/``.
    """

    user_id: uuid.UUID
    job: BackgroundAiJob
