import uuid
from dataclasses import dataclass, field
from decimal import Decimal

from app.core.tavily_pricing_constants import TAVILY_ADVANCED_SEARCH_CREDITS


@dataclass
class TavilySearchMeter:
    """What one Tavily search is billed, filled in as it runs.

    Starts at the estimate (``TAVILY_ADVANCED_SEARCH_CREDITS``): a search is counted from the moment
    its request is sent. ``measured`` replaces it with the credits Tavily reported; ``unbilled`` zeroes
    it for a request Tavily refused before searching.
    """

    user_id: uuid.UUID
    context_id: uuid.UUID | None
    credits: Decimal = TAVILY_ADVANCED_SEARCH_CREDITS
    is_measured: bool = False
    error: str | None = field(default=None)

    def measured(self, credits: Decimal) -> None:
        self.credits = credits
        self.is_measured = True

    def unbilled(self) -> None:
        self.credits = Decimal(0)
