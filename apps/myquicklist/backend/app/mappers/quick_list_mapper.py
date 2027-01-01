"""QuickList rows <-> API shapes and insert values."""
import uuid
from typing import Any

from app.core.categorizer_list_option import CategorizerListOption
from app.core.list_kind import ListKind
from app.core.starter_list import StarterList
from app.core.starter_lists import STARTER_LISTS
from app.models.quick_list.quick_list import QuickList
from app.schemas.quick_list.list_create_request import ListCreateRequest
from app.schemas.quick_list.list_response import ListResponse


def to_response(row: QuickList, open_count: int) -> ListResponse:
    return ListResponse(
        id=row.id,
        name=row.name,
        kind=ListKind(row.kind),
        description=row.description,
        sort_order=row.sort_order,
        is_system=row.is_system,
        open_count=open_count,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def starter_values(user_id: uuid.UUID, starter: StarterList) -> dict[str, Any]:
    return {
        "user_id": user_id,
        "name": starter.name,
        "kind": starter.kind.value,
        "description": starter.description,
        "sort_order": starter.sort_order,
        "is_system": starter.is_system,
    }


def starter_rows(user_id: uuid.UUID) -> list[dict[str, Any]]:
    """Insert values for every starter list (Unsorted included) of ``user_id``."""
    return [starter_values(user_id, starter) for starter in STARTER_LISTS]


def new_list(user_id: uuid.UUID, request: ListCreateRequest, sort_order: int) -> QuickList:
    return QuickList(
        user_id=user_id,
        name=request.name,
        kind=request.kind.value,
        description=request.description,
        sort_order=sort_order,
        is_system=False,
    )


def to_categorizer_option(row: QuickList) -> CategorizerListOption:
    return CategorizerListOption(
        id=row.id,
        name=row.name,
        kind=ListKind(row.kind),
        description=row.description,
        is_system=row.is_system,
    )
