"""Import endpoints for bank CSV files."""
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile
from platform_shared.core.capped_upload import read_upload_or_reject

from app.core.context import RequestContext
from app.core.permissions import require_write_access
from app.schemas.transactions.imports import ImportResult
from app.schemas.transactions.transaction import TransactionScope
from app.services.transactions import import_service
from app.services.transactions.foreign_reference_error import ForeignReferenceError
from app.services.transactions.personal_property_error import PersonalPropertyError

router = APIRouter(prefix="/imports", tags=["imports"])


@router.post("/bank-csv", response_model=ImportResult)
async def import_bank_csv(
    file: UploadFile,
    property_id: Optional[uuid.UUID] = Query(None),
    account_id: Optional[uuid.UUID] = Query(None),
    transaction_scope: TransactionScope = Query("rental"),
    spending_category_id: Optional[uuid.UUID] = Query(None),
    ctx: RequestContext = Depends(require_write_access),
) -> ImportResult:
    content_bytes = await read_upload_or_reject(
        file,
        import_service.MAX_CSV_SIZE,
        status_code=413,
        detail=import_service.csv_too_large_message(),
    )
    try:
        return await import_service.import_bank_csv_file(
            ctx, content_bytes, file.filename or "", property_id, account_id,
            transaction_scope=transaction_scope,
            spending_category_id=spending_category_id,
        )
    except (ForeignReferenceError, PersonalPropertyError) as e:
        raise HTTPException(status_code=422, detail=str(e))
    except ValueError as e:
        status = 413 if "too large" in str(e) else 422 if "format" in str(e) or "No transactions" in str(e) else 400
        raise HTTPException(status_code=status, detail=str(e))
