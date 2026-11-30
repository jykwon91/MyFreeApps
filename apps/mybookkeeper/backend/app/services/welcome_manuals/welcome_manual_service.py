"""Welcome-manual service — orchestration only (load → decide → persist).

Tenant isolation is via ``organization_id``; ``user_id`` is accepted for the
audit-log context and recorded as the manual's owner on create. Section CRUD
lives in ``welcome_manual_section_service``.
"""
import uuid

from app.core.welcome_manual_constants import (
    DEFAULT_WELCOME_MANUAL_SECTION_FIELDS,
    DEFAULT_WELCOME_MANUAL_SECTIONS,
)
from app.db.session import AsyncSessionLocal, unit_of_work
from app.repositories import (
    property_repo,
    welcome_manual_place_repo,
    welcome_manual_repo,
    welcome_manual_room_repo,
    welcome_manual_section_field_repo,
    welcome_manual_section_image_repo,
    welcome_manual_section_repo,
    welcome_manual_unlock_attempt_repo,
)
from app.schemas.welcome_manuals.welcome_manual_create_request import (
    WelcomeManualCreateRequest,
)
from app.schemas.welcome_manuals.welcome_manual_list_response import (
    WelcomeManualListResponse,
)
from app.schemas.welcome_manuals.welcome_manual_place_response import (
    WelcomeManualPlaceResponse,
)
from app.schemas.welcome_manuals.welcome_manual_response import WelcomeManualResponse
from app.schemas.welcome_manuals.welcome_manual_room_response import (
    WelcomeManualRoomResponse,
)
from app.schemas.welcome_manuals.welcome_manual_section_field_response import (
    WelcomeManualSectionFieldResponse,
)
from app.schemas.welcome_manuals.welcome_manual_section_image_response import (
    WelcomeManualSectionImageResponse,
)
from app.schemas.welcome_manuals.welcome_manual_section_response import (
    WelcomeManualSectionResponse,
)
from app.schemas.welcome_manuals.welcome_manual_summary import WelcomeManualSummary
from app.schemas.welcome_manuals.welcome_manual_update_request import (
    WelcomeManualUpdateRequest,
)
from app.services.properties.property_not_found_error import PropertyNotFoundError
from app.services.welcome_manuals.section_image_response_builder import (
    attach_presigned_urls,
)
from app.services.welcome_manuals.welcome_manual_scope import ManualNotFoundError


async def _build_section_responses(sections, images, fields) -> list[WelcomeManualSectionResponse]:
    """Build ordered section responses with each section's fields + images attached.

    ``images`` and ``fields`` are flat lists of ORM rows spanning ALL the
    sections; presigned URLs are minted once over the flat image list (one HEAD
    per image), then both are grouped by section. No SQLAlchemy relationships
    exist on the section model — ``model_validate`` falls back to the field
    defaults, and we overwrite them here — which keeps this safe under async
    (no lazy load).
    """
    image_responses = [WelcomeManualSectionImageResponse.model_validate(img) for img in images]
    signed = await attach_presigned_urls(image_responses)
    images_by_section: dict[uuid.UUID, list[WelcomeManualSectionImageResponse]] = {}
    for image in signed:
        images_by_section.setdefault(image.section_id, []).append(image)

    field_responses = [WelcomeManualSectionFieldResponse.model_validate(f) for f in fields]
    fields_by_section: dict[uuid.UUID, list[WelcomeManualSectionFieldResponse]] = {}
    for field in field_responses:
        fields_by_section.setdefault(field.section_id, []).append(field)

    return [
        WelcomeManualSectionResponse.model_validate(s).model_copy(
            update={
                "fields": fields_by_section.get(s.id, []),
                "images": images_by_section.get(s.id, []),
            },
        )
        for s in sections
    ]


def _to_response(
    manual, section_responses=(), place_responses=(), room_responses=(),
) -> WelcomeManualResponse:
    """Convert an ORM manual + pre-built section/place/room responses to a
    response model.

    Centralising this construction prevents drift between get / create /
    update response shapes.
    """
    base = WelcomeManualResponse.model_validate(manual)
    return base.model_copy(
        update={
            "rooms": list(room_responses),
            "sections": list(section_responses),
            "places": list(place_responses),
            "share_paused": manual.share_frozen_at is not None,
        },
    )


async def get_manual(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,  # noqa: ARG001 — accepted for audit context
    manual_id: uuid.UUID,
) -> WelcomeManualResponse:
    """Load a single manual with its sections.

    Raises ManualNotFoundError if the manual does not exist, is soft-deleted,
    or belongs to a different organization.
    """
    async with AsyncSessionLocal() as db:
        manual = await welcome_manual_repo.get_by_id(db, manual_id, organization_id)
        if manual is None:
            raise ManualNotFoundError(f"Welcome manual {manual_id} not found")
        sections = await welcome_manual_section_repo.list_by_manual(db, manual.id)
        section_ids = [s.id for s in sections]
        images = await welcome_manual_section_image_repo.list_by_section_ids(db, section_ids)
        fields = await welcome_manual_section_field_repo.list_by_section_ids(db, section_ids)
        places = await welcome_manual_place_repo.list_by_manual(db, manual.id)
        rooms = await welcome_manual_room_repo.list_by_manual(db, manual.id)
    place_responses = [WelcomeManualPlaceResponse.model_validate(p) for p in places]
    room_responses = [WelcomeManualRoomResponse.model_validate(r) for r in rooms]
    return _to_response(
        manual,
        await _build_section_responses(sections, images, fields),
        place_responses,
        room_responses,
    )


async def list_manuals(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,  # noqa: ARG001 — accepted for audit context
    *,
    limit: int = 50,
    offset: int = 0,
) -> WelcomeManualListResponse:
    """List active (non-deleted) manuals for an organization."""
    async with AsyncSessionLocal() as db:
        manuals = await welcome_manual_repo.list_by_organization(
            db, organization_id, limit=limit, offset=offset,
        )
        total = await welcome_manual_repo.count_by_organization(db, organization_id)
        counts = await welcome_manual_section_repo.counts_by_manual_ids(
            db, [m.id for m in manuals],
        )
    items = [
        WelcomeManualSummary(
            id=m.id,
            title=m.title,
            property_id=m.property_id,
            section_count=counts.get(m.id, 0),
            created_at=m.created_at,
            updated_at=m.updated_at,
        )
        for m in manuals
    ]
    has_more = (offset + len(items)) < total
    return WelcomeManualListResponse(items=items, total=total, has_more=has_more)


async def create_manual(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: WelcomeManualCreateRequest,
) -> WelcomeManualResponse:
    """Create a new manual scoped to the caller's organization.

    If ``property_id`` is supplied, verifies it belongs to the same org before
    insert. When ``seed_default_sections`` is True, pre-seeds the stub sections.

    Raises PropertyNotFoundError if ``property_id`` is not in the caller's org.
    """
    async with unit_of_work() as db:
        if payload.property_id is not None:
            prop = await property_repo.get_by_id(db, payload.property_id, organization_id)
            if prop is None:
                raise PropertyNotFoundError(f"Property {payload.property_id} not found")

        manual = await welcome_manual_repo.create_manual(
            db,
            organization_id=organization_id,
            user_id=user_id,
            property_id=payload.property_id,
            title=payload.title,
            intro_text=payload.intro_text,
        )

        sections = []
        fields = []
        if payload.seed_default_sections:
            for index, title in enumerate(DEFAULT_WELCOME_MANUAL_SECTIONS):
                section = await welcome_manual_section_repo.create(
                    db,
                    manual_id=manual.id,
                    title=title,
                    body=None,
                    display_order=index,
                )
                sections.append(section)
                for field_index, label in enumerate(
                    DEFAULT_WELCOME_MANUAL_SECTION_FIELDS.get(title, ()),
                ):
                    field = await welcome_manual_section_field_repo.create(
                        db,
                        section_id=section.id,
                        label=label,
                        value=None,
                        display_order=field_index,
                    )
                    fields.append(field)

        # Freshly-seeded sections never have images yet. New manuals start
        # with zero places and zero rooms — a manual is whole-property until
        # the host splits it by room.
        return _to_response(manual, await _build_section_responses(sections, [], fields), [], [])


async def update_manual(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,  # noqa: ARG001 — accepted for audit context
    manual_id: uuid.UUID,
    payload: WelcomeManualUpdateRequest,
) -> WelcomeManualResponse:
    """Apply allowlisted updates to a manual.

    Raises ManualNotFoundError if the manual does not exist / is soft-deleted
    / belongs to a different org, or PropertyNotFoundError if the update
    re-tags it to a property outside the caller's organization.
    """
    fields = payload.to_update_dict()

    async with unit_of_work() as db:
        new_property_id = fields.get("property_id")
        if new_property_id is not None:
            prop = await property_repo.get_by_id(db, new_property_id, organization_id)
            if prop is None:
                raise PropertyNotFoundError(f"Property {new_property_id} not found")

        manual = await welcome_manual_repo.update_manual(
            db, manual_id, organization_id, fields,
        )
        if manual is None:
            raise ManualNotFoundError(f"Welcome manual {manual_id} not found")

        sections = await welcome_manual_section_repo.list_by_manual(db, manual.id)
        section_ids = [s.id for s in sections]
        images = await welcome_manual_section_image_repo.list_by_section_ids(db, section_ids)
        fields = await welcome_manual_section_field_repo.list_by_section_ids(db, section_ids)
        places = await welcome_manual_place_repo.list_by_manual(db, manual.id)
        rooms = await welcome_manual_room_repo.list_by_manual(db, manual.id)
        place_responses = [WelcomeManualPlaceResponse.model_validate(p) for p in places]
        room_responses = [WelcomeManualRoomResponse.model_validate(r) for r in rooms]
        return _to_response(
            manual,
            await _build_section_responses(sections, images, fields),
            place_responses,
            room_responses,
        )


async def soft_delete_manual(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,  # noqa: ARG001 — accepted for audit context
    manual_id: uuid.UUID,
) -> None:
    """Soft-delete a manual scoped to the caller's organization.

    Its share link stops resolving at once, and the guest-PIN attempt rows go
    in the same transaction: a deleted manual keeps no record of its visitors'
    networks.

    Raises ManualNotFoundError if no row was updated (missing, already
    deleted, or in a different org).
    """
    async with unit_of_work() as db:
        deleted = await welcome_manual_repo.soft_delete_by_id(db, manual_id, organization_id)
        if deleted:
            await welcome_manual_unlock_attempt_repo.delete_for_manual(db, manual_id)
    if not deleted:
        raise ManualNotFoundError(f"Welcome manual {manual_id} not found")
