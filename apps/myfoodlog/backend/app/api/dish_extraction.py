"""Dish extraction: reads dishes out of a voice transcript. Every route needs the signed-in user.

    POST   /visits/extract-dishes   {transcript, place_name?} -> {dishes, would_return, notes}

Nothing is saved: the transcript is read once and dropped, and the owner confirms the suggestions through
``POST /dishes`` and ``PATCH /visits/{id}``. Each call spends one of the user's daily ``extract`` units; a call
that fails gives it back. Failures carry a stable ``detail.code`` (``ExtractionErrorCode``).
"""
from fastapi import APIRouter, Depends, HTTPException, status

from app.core.auth import current_active_user
from app.core.daily_cap_reached_error import DailyCapReachedError
from app.core.dish_extraction_error import DishExtractionError
from app.core.extraction_error_code import ExtractionErrorCode
from app.core.rate_limit import check_extract_rate_limit
from app.models.user.user import User
from app.schemas.food_log.dish_extraction_request import DishExtractionRequest
from app.schemas.food_log.dish_extraction_response import DishExtractionResponse
from app.services.food_log import dish_extraction_service

router = APIRouter(prefix="/visits", tags=["dish extraction"], dependencies=[Depends(current_active_user)])

_FAILURES: dict[ExtractionErrorCode, tuple[int, str]] = {
    ExtractionErrorCode.DAILY_CAP_REACHED: (status.HTTP_429_TOO_MANY_REQUESTS, "Daily dish extraction limit reached"),
    ExtractionErrorCode.RATE_LIMITED: (status.HTTP_429_TOO_MANY_REQUESTS, "Dish extraction is busy, try again shortly"),
    ExtractionErrorCode.UNAVAILABLE: (status.HTTP_503_SERVICE_UNAVAILABLE, "Dish extraction is unavailable right now"),
    ExtractionErrorCode.NOT_CONFIGURED: (status.HTTP_503_SERVICE_UNAVAILABLE, "Dish extraction is not available"),
    ExtractionErrorCode.TRANSCRIPT_REJECTED: (status.HTTP_422_UNPROCESSABLE_CONTENT, "This transcript can't be read"),
    ExtractionErrorCode.BAD_REPLY: (status.HTTP_503_SERVICE_UNAVAILABLE, "Dish extraction gave no usable answer"),
}


def _failure(code: ExtractionErrorCode) -> HTTPException:
    status_code, message = _FAILURES[code]
    return HTTPException(status_code=status_code, detail={"code": code.value, "message": message})


@router.post("/extract-dishes", response_model=DishExtractionResponse, dependencies=[Depends(check_extract_rate_limit)])
async def extract_dishes(body: DishExtractionRequest, user: User = Depends(current_active_user)) -> DishExtractionResponse:
    try:
        return await dish_extraction_service.extract(user.id, body)
    except DailyCapReachedError as exc:
        raise _failure(ExtractionErrorCode.DAILY_CAP_REACHED) from exc
    except DishExtractionError as exc:
        raise _failure(exc.code) from exc
