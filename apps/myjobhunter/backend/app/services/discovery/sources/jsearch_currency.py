"""The salary currency of a JSearch posting."""
from __future__ import annotations

from typing import Any

from app.core.currency_code import normalize_currency_code

# Currency for a posting whose payload names none, by the posting's country.
# Only the countries a search can target; anything else stays unknown (None).
# "UK" is not an ISO 3166 code but feeds send it.
COUNTRY_CURRENCY: dict[str, str] = {"US": "USD", "CA": "CAD", "GB": "GBP", "UK": "GBP", "AU": "AUD"}


def salary_currency(raw: dict[str, Any]) -> str | None:
    """The payload's own currency code, else the country's, else ``None``.

    ``None`` is stored as NULL (the column has no default), never as dollars:
    a GBP salary must not be shown as USD.
    """
    declared = normalize_currency_code(raw.get("job_salary_currency"))
    if declared:
        return declared
    country = raw.get("job_country")
    return COUNTRY_CURRENCY.get(country.strip().upper()) if isinstance(country, str) else None
