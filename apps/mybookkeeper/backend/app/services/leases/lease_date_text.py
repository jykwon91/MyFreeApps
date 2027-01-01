"""Read a lease's move-in / move-out date from the text a host entered.

Only forms with one reading are accepted: ISO (``2026-05-01``, what a date input sends) and a
spelled-out month (``May 1, 2026``, ``1st May 2026``). ``05/01/2026`` is refused rather than
guessed: it is the 5th of January in half the world, and a wrong start date moves rent between houses.
"""
import datetime as _dt
import re
from typing import Any

# Written out, not read from ``calendar``, whose names follow the server's locale.
_MONTH_NAMES = (
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december",
)
_MONTHS: dict[str, int] = {
    **{name: number for number, name in enumerate(_MONTH_NAMES, start=1)},
    **{name[:3]: number for number, name in enumerate(_MONTH_NAMES, start=1)},
    "sept": 9,
}
_MONTH = r"(?P<month>[A-Za-z]{3,9})\.?"
_DAY = r"(?P<day>\d{1,2})(?:st|nd|rd|th)?"
_YEAR = r"(?P<year>\d{4})"
_MONTH_FIRST = re.compile(rf"^{_MONTH}\s+{_DAY}(?:,\s*|\s+){_YEAR}$", re.IGNORECASE)
_DAY_FIRST = re.compile(rf"^{_DAY}\s+(?:of\s+)?{_MONTH},?\s+{_YEAR}$", re.IGNORECASE)


def parse_lease_date(value: Any) -> _dt.date | None:
    """The date the text names, or ``None`` when it names none or more than one."""
    if isinstance(value, _dt.datetime):
        return None
    if isinstance(value, _dt.date):
        return value
    if not isinstance(value, str):
        return None
    text = value.strip()
    try:
        return _dt.date.fromisoformat(text)
    except ValueError:
        pass
    for pattern in (_MONTH_FIRST, _DAY_FIRST):
        match = pattern.match(text)
        if match is None:
            continue
        month = _MONTHS.get(match["month"].lower())
        if month is None:
            return None
        try:
            return _dt.date(int(match["year"]), month, int(match["day"]))
        except ValueError:
            return None
    return None
