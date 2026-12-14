"""Whether a saved person and a LinkedIn connection are the same individual.

By profile slug. When neither side has one, by full name at the same company.
"""
from __future__ import annotations

from app.core.company_key import company_key
from app.models.people.linkedin_connection import LinkedInConnection
from app.models.people.person import Person


def full_name(connection: LinkedInConnection) -> str:
    return f"{connection.first_name} {connection.last_name}".strip()


def _name_key(name: str) -> str:
    return " ".join(name.split()).casefold()


def connection_key(connection: LinkedInConnection) -> tuple[str, ...]:
    if connection.linkedin_slug is not None:
        return ("slug", connection.linkedin_slug)
    return ("name", connection.company_key, _name_key(full_name(connection)))


def person_key(person: Person) -> tuple[str, ...]:
    """``person.company`` must be loaded."""
    if person.linkedin_slug is not None:
        return ("slug", person.linkedin_slug)
    return ("name", company_key(person.company.name), _name_key(person.name or ""))
