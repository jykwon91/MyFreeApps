"""What a Tavily search costs, for the AI spend ceiling.

Source: https://docs.tavily.com/documentation/api-credits (read 2026-12-28). A ``/search`` costs
1 credit at ``search_depth=basic`` and 2 at ``advanced`` (what MJH sends). The unit is the CREDIT.
Pay-as-you-go is $0.008 a credit, the dearest rate on the page (monthly plans run $0.0075 down to
$0.005 a credit), so pricing every credit at it can only over-count a plan's spend: the ceiling
errs toward stopping early, never toward spending past itself.

The credits of a search are MEASURED when Tavily reports them (``include_usage`` puts
``usage.credits`` in the response); otherwise ``TAVILY_ADVANCED_SEARCH_CREDITS`` is the estimate.
The dollars per credit are always this constant, an assumption about the account's plan.
"""
from decimal import Decimal
from typing import Final

TAVILY_USD_PER_CREDIT: Final = Decimal("0.008")
TAVILY_ADVANCED_SEARCH_CREDITS: Final = Decimal(2)

# Answers Tavily gives for a request it refused before running the search (bad request, bad key,
# validation, rate limit, plan or pay-as-you-go limit, flex capacity). They are not billed, so they
# add no spend. Every other failure after the request left (a 5xx, a timeout, a body that can't be
# read) may have been billed: the docs don't say failed searches are free, so they count at the
# estimate.
TAVILY_UNBILLED_STATUS_CODES: Final = frozenset({400, 401, 422, 429, 432, 433, 434})
