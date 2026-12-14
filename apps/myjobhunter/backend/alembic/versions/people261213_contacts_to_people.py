"""Turn application contacts into people at a company

Revision ID: people261213
Revises: jsunexp261213
Create Date: 2026-12-13

Renames ``application_contacts`` to ``people`` (rows kept). A person now belongs
to a company and only optionally to an application, so one can be saved before
applying. Also adds ``title`` and ``linkedin_slug`` and three relationship values.

``linkedin_slug`` is filled from the stored URL where it is a profile link; when
two rows of one user hold the same profile, the later ones keep NULL. Stored URLs
are left exactly as they are.

Downgrade: the old table can't hold a person without an application, a title or
the new relationship values. It first copies every row to
``people_downgrade_archive`` and the next upgrade restores from it.
"""
import logging
import re
import unicodedata
from collections.abc import Sequence
from urllib.parse import unquote, urlsplit

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "people261213"
down_revision: str | None = "jsunexp261213"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

logger = logging.getLogger("alembic.runtime.migration")

_ARCHIVE = "people_downgrade_archive"
_OLD_ROLES = "'recruiter','hiring_manager','interviewer','referrer','other'"
_NEW_ROLES = "'recruiter','hiring_manager','interviewer','referrer','alumni','engineer','peer','other'"
_COLUMNS = (
    "id, user_id, company_id, application_id, name, title, email, linkedin_url, "
    "linkedin_slug, role, notes, created_at, updated_at"
)


def upgrade() -> None:
    _rename("application_contacts", "people")
    op.drop_constraint("chk_appcontact_role", "people", type_="check")
    op.create_check_constraint("chk_people_role", "people", f"role IS NULL OR role IN ({_NEW_ROLES})")

    op.add_column("people", sa.Column("company_id", postgresql.UUID(as_uuid=True), nullable=True))
    op.execute(
        "UPDATE people p SET company_id = a.company_id FROM applications a WHERE a.id = p.application_id"
    )
    op.alter_column("people", "company_id", nullable=False)
    op.create_foreign_key(
        "people_company_id_fkey", "people", "companies", ["company_id"], ["id"], ondelete="CASCADE",
    )
    op.create_index("ix_people_company_id", "people", ["company_id"])

    op.alter_column("people", "application_id", nullable=True)
    _replace_application_fk("people", ondelete="SET NULL")

    op.add_column("people", sa.Column("title", sa.String(200), nullable=True))
    op.add_column("people", sa.Column("linkedin_slug", sa.String(100), nullable=True))

    if sa.inspect(op.get_bind()).has_table(_ARCHIVE):
        _restore_archive()

    _backfill_linkedin_slugs(op.get_bind())
    op.create_check_constraint(
        "chk_people_linkedin_slug_lowercase", "people",
        "linkedin_slug IS NULL OR linkedin_slug = lower(linkedin_slug)",
    )
    op.create_index(
        "uq_people_user_linkedin_slug", "people", ["user_id", "linkedin_slug"],
        unique=True, postgresql_where=sa.text("linkedin_slug IS NOT NULL"),
    )
    # Account deletion erases a removed row's history by table name.
    op.execute("UPDATE audit_logs SET table_name = 'people' WHERE table_name = 'application_contacts'")


def downgrade() -> None:
    _archive_people()
    removed = op.get_bind().execute(sa.text("DELETE FROM people WHERE application_id IS NULL")).rowcount
    logger.warning(
        "people261213 downgrade: moved %s people without an application to %s", removed, _ARCHIVE,
    )
    op.execute(f"UPDATE people SET role = 'other' WHERE role NOT IN ({_OLD_ROLES})")

    op.drop_index("uq_people_user_linkedin_slug", table_name="people")
    op.drop_constraint("chk_people_linkedin_slug_lowercase", "people", type_="check")
    op.drop_column("people", "linkedin_slug")
    op.drop_column("people", "title")
    op.drop_index("ix_people_company_id", table_name="people")
    op.drop_constraint("people_company_id_fkey", "people", type_="foreignkey")
    op.drop_column("people", "company_id")
    op.alter_column("people", "application_id", nullable=False)
    _replace_application_fk("people", ondelete="CASCADE")

    op.drop_constraint("chk_people_role", "people", type_="check")
    op.create_check_constraint("chk_appcontact_role", "people", f"role IS NULL OR role IN ({_OLD_ROLES})")
    _rename("people", "application_contacts")
    op.execute("UPDATE audit_logs SET table_name = 'application_contacts' WHERE table_name = 'people'")


def _rename(old: str, new: str) -> None:
    op.rename_table(old, new)
    op.execute(f"ALTER TABLE {new} RENAME CONSTRAINT {old}_pkey TO {new}_pkey")
    for column in ("user_id", "application_id"):
        op.execute(f"ALTER TABLE {new} RENAME CONSTRAINT {old}_{column}_fkey TO {new}_{column}_fkey")
        op.execute(f"ALTER INDEX ix_{old}_{column} RENAME TO ix_{new}_{column}")


def _replace_application_fk(table: str, *, ondelete: str) -> None:
    name = f"{table}_application_id_fkey"
    op.drop_constraint(name, table, type_="foreignkey")
    op.create_foreign_key(name, table, "applications", ["application_id"], ["id"], ondelete=ondelete)


def _archive_people() -> None:
    op.execute(f"CREATE TABLE {_ARCHIVE} AS SELECT {_COLUMNS} FROM people")
    # So deleting an account or company while rolled back still removes its people.
    for column, parent in (("user_id", "users"), ("company_id", "companies")):
        op.create_foreign_key(
            f"{_ARCHIVE}_{column}_fkey", _ARCHIVE, parent, [column], ["id"], ondelete="CASCADE",
        )


def _restore_archive() -> None:
    # Edits made while rolled back win: only what the old table couldn't hold comes back.
    op.execute(f"UPDATE people p SET title = a.title FROM {_ARCHIVE} a WHERE a.id = p.id")
    op.execute(
        f"UPDATE people p SET role = a.role FROM {_ARCHIVE} a "
        f"WHERE a.id = p.id AND p.role = 'other' AND a.role NOT IN ({_OLD_ROLES})"
    )
    # Slugs are left out: the backfill that follows assigns them.
    columns = _COLUMNS.replace("linkedin_slug, ", "")
    op.execute(
        f"INSERT INTO people ({columns}) SELECT {columns} FROM {_ARCHIVE} WHERE application_id IS NULL"
    )
    op.drop_table(_ARCHIVE)


def _backfill_linkedin_slugs(bind: sa.engine.Connection) -> None:
    """Give each user's earliest row for a profile its slug."""
    rows = bind.execute(sa.text(
        "SELECT id, user_id, linkedin_url FROM people WHERE linkedin_url IS NOT NULL "
        "ORDER BY created_at, id"
    )).fetchall()
    taken: set[tuple[object, str]] = set()
    updates: list[dict[str, object]] = []
    for row in rows:
        slug = _profile_slug(row.linkedin_url)
        if slug is None or (row.user_id, slug) in taken:
            continue
        taken.add((row.user_id, slug))
        updates.append({"id": row.id, "slug": slug})
    if updates:
        bind.execute(sa.text("UPDATE people SET linkedin_slug = :slug WHERE id = :id"), updates)


def _profile_slug(url: str) -> str | None:
    """Frozen copy of the slug rule in ``app.core.linkedin_profile``."""
    text = url.strip()
    if "://" not in text:
        text = f"https://{text}"
    try:
        parts = urlsplit(text)
        port = parts.port
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or parts.username or port is not None:
        return None
    if not re.fullmatch(r"(?:(?:www|[a-z]{2})\.)?linkedin\.com", parts.hostname or ""):
        return None
    segments = [segment for segment in parts.path.split("/") if segment]
    if len(segments) == 3 and re.fullmatch(r"[A-Za-z]{2}", segments[2]):
        segments = segments[:2]
    if len(segments) != 2 or segments[0].lower() != "in":
        return None
    try:
        slug = unicodedata.normalize("NFC", unquote(segments[1], errors="strict")).lower()
    except UnicodeDecodeError:
        return None
    if len(slug) > 100 or not all(c in "-_" or unicodedata.category(c)[0] in "LMN" for c in slug):
        return None
    return slug
