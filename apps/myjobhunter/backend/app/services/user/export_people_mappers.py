"""Account export mappers for saved people and imported LinkedIn connections.

The rules in ``export_mappers`` apply: every exported field is listed.
"""
from app.models.people.linkedin_connection import LinkedInConnection
from app.models.people.person import Person
from app.services.user.export_values import iso, opt_str


def person_to_export_dict(item: Person) -> dict:
    return {
        "id": str(item.id),
        "company_id": str(item.company_id),
        "application_id": opt_str(item.application_id),
        "name": item.name,
        "title": item.title,
        "email": item.email,
        "linkedin_url": item.linkedin_url,
        "linkedin_slug": item.linkedin_slug,
        "role": item.role,
        "notes": item.notes,
        "connection_note": item.connection_note,
        "follow_up_message": item.follow_up_message,
        "status": item.status,
        "status_changed_at": iso(item.status_changed_at),
        "next_follow_up_on": iso(item.next_follow_up_on),
        "created_at": iso(item.created_at),
        "updated_at": iso(item.updated_at),
    }


def linkedin_connection_to_export_dict(item: LinkedInConnection) -> dict:
    return {
        "id": str(item.id),
        "first_name": item.first_name,
        "last_name": item.last_name,
        "profile_url": item.profile_url,
        "linkedin_slug": item.linkedin_slug,
        "company_raw": item.company_raw,
        "company_key": item.company_key,
        "position": item.position,
        "connected_on": iso(item.connected_on),
        "imported_at": iso(item.imported_at),
        "created_at": iso(item.created_at),
        "updated_at": iso(item.updated_at),
    }
