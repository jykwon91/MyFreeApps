"""How an extracted email item would be filed, shared by booking and proof capture."""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tags import transaction_type_for_category
from app.mappers.extraction_mapper import derive_category, derive_transaction_type
from app.mappers.transaction_mapper import reconcile_type_category
from app.models.extraction.extraction_types import ExtractionData
from app.models.extraction.filing_suggestion import FilingSuggestion
from app.services.classification.rule_engine import classify
from app.services.extraction.sender_category_service import match_sender_category


async def suggest_filing(
    db: AsyncSession,
    data: ExtractionData,
    *,
    organization_id: uuid.UUID,
    tags: list[str],
    property_id: uuid.UUID | None,
    count_rule_use: bool,
) -> FilingSuggestion:
    """``count_rule_use`` is False when nothing is filed, so a matching payee rule isn't counted as applied."""
    vendor = data.get("vendor")
    category = derive_category(tags)
    if category == "uncategorized" and vendor:
        sender_category = match_sender_category(vendor)
        if sender_category:
            category = sender_category
            if category not in tags:
                tags = [*tags, category]
    rule_override = await classify(
        db, organization_id, vendor, category,
        address=data.get("address"),
        email_sender=data.get("sender"),
        filename=data.get("file_name"),
        count_use=count_rule_use,
    )
    activity_id = None
    txn_type = derive_transaction_type(tags)
    if rule_override:
        category = rule_override[0]
        if rule_override[1] and not property_id:
            property_id = rule_override[1]
        activity_id = rule_override[2]
        txn_type = transaction_type_for_category(category)
    return FilingSuggestion(
        category=category,
        txn_type=reconcile_type_category(txn_type, category),
        tags=tags,
        property_id=property_id,
        activity_id=activity_id,
    )
