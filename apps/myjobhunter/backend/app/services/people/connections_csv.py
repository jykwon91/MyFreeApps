"""Read LinkedIn's ``Connections.csv``. Text handling only.

The file may open with a "Notes:" preamble, so the header row is searched for.
The Email Address column is never read.
"""
from __future__ import annotations

import csv
import io
from datetime import date, datetime

from app.core import linkedin_connection_messages as messages
from app.core.company_key import company_key
from app.core.linkedin_connection_limits import (
    CONNECTION_COMPANY_MAX_LEN,
    CONNECTION_NAME_MAX_LEN,
    CONNECTION_POSITION_MAX_LEN,
    CONNECTION_URL_MAX_LEN,
)
from app.core.linkedin_profile import parse_linkedin_profile
from app.services.people.connections_file_error import ConnectionsFileError
from app.services.people.parsed_connections import ParsedConnections

_REQUIRED_HEADERS = frozenset({"first name", "last name", "company"})
# LinkedIn writes "05 Jan 2024".
_CONNECTED_ON_FORMAT = "%d %b %Y"
_MAX_LENGTHS = {
    "first name": CONNECTION_NAME_MAX_LEN,
    "last name": CONNECTION_NAME_MAX_LEN,
    "company": CONNECTION_COMPANY_MAX_LEN,
    "position": CONNECTION_POSITION_MAX_LEN,
    "url": CONNECTION_URL_MAX_LEN,
}


def parse_connections_csv(text: str) -> ParsedConnections:
    """Every importable row, and how many lines were left out as broken or repeated."""
    lines = io.StringIO(text, newline="").readlines()
    header_at, headers = _find_header(lines)
    reader = csv.reader(lines[header_at + 1:])
    rows: list[dict[str, object]] = []
    seen_slugs: set[object] = set()
    skipped = 0
    consumed = 0
    while True:
        try:
            fields: list[str] | None = next(reader)
        except StopIteration:
            break
        except csv.Error:
            fields = None
        # A stray quote swallows the lines after it, so each one counts as skipped.
        spanned, consumed = reader.line_num - consumed, reader.line_num
        if fields is not None and not any(field.strip() for field in fields):
            continue
        row = _to_row(headers, fields) if fields is not None else None
        slug = row["linkedin_slug"] if row is not None else None
        if row is None or slug in seen_slugs:
            skipped += spanned
            continue
        if slug is not None:
            seen_slugs.add(slug)
        rows.append(row)
    return ParsedConnections(rows=rows, skipped=skipped)


def _find_header(lines: list[str]) -> tuple[int, list[str]]:
    for index, line in enumerate(lines):
        try:
            fields = next(csv.reader([line]), [])
        except csv.Error:
            continue
        headers = [field.strip().lower() for field in fields]
        if _REQUIRED_HEADERS <= set(headers):
            return index, headers
    raise ConnectionsFileError(messages.NO_HEADER)


def _to_row(headers: list[str], fields: list[str]) -> dict[str, object] | None:
    """``None`` for a broken row: wrong column count, no name, or an impossible value."""
    if len(fields) != len(headers) or any("\x00" in field or "\n" in field for field in fields):
        return None
    values = {header: field.strip() for header, field in zip(headers, fields)}
    if any(len(values.get(name, "")) > limit for name, limit in _MAX_LENGTHS.items()):
        return None
    first_name, last_name = values["first name"], values["last name"]
    if not first_name and not last_name:
        return None
    url = values.get("url", "")
    profile = parse_linkedin_profile(url) if url else None
    company = values["company"]
    return {
        "first_name": first_name,
        "last_name": last_name,
        "profile_url": profile.url if profile else (url or None),
        "linkedin_slug": profile.slug if profile else None,
        "company_raw": company,
        "company_key": company_key(company),
        "position": values.get("position", ""),
        "connected_on": _connected_on(values.get("connected on", "")),
    }


def _connected_on(value: str) -> date | None:
    try:
        return datetime.strptime(value, _CONNECTED_ON_FORMAT).date()
    except ValueError:
        return None
