"""Check Claude's parsed JSON against the reply shape, cleaning what is merely untidy and refusing the rest.

The reply is the model's reading of untrusted text, so nothing in it is trusted: each field is cleaned and
typed here, and an entry that is not a dish is dropped. Only a reply with no usable shape at all
(not an object, no ``dishes`` list) is refused.
"""
from pydantic import ValidationError

from app.core.extraction_constants import EXTRACTED_MAX_DISHES, EXTRACTED_NOTES_MAX_LENGTH
from app.core.extraction_reply_error import ExtractionReplyError
from app.core.food_log_constants import DISH_NAME_MAX_LENGTH
from app.core.reaction import Reaction
from app.schemas.food_log.dish_extraction_response import DishExtractionResponse
from app.schemas.food_log.extracted_dish import ExtractedDish
from app.services.extraction.text_cleaning import clean_model_text

_REACTIONS = frozenset(reaction.value for reaction in Reaction)


def _reaction(value: object) -> str | None:
    if isinstance(value, str) and value in _REACTIONS:
        return value
    return None


def _flag(value: object) -> bool | None:
    if isinstance(value, bool):
        return value
    return None


def _dish(raw: object) -> ExtractedDish | None:
    if not isinstance(raw, dict):
        return None
    name = clean_model_text(raw.get("name"), DISH_NAME_MAX_LENGTH)
    if name is None:
        return None
    return ExtractedDish(name=name, reaction=_reaction(raw.get("reaction")), order_again=_flag(raw.get("order_again")))


def parse_reply(data: object) -> DishExtractionResponse:
    """The cleaned result, or ``ExtractionReplyError`` when the reply has no usable shape."""
    if not isinstance(data, dict) or not isinstance(data.get("dishes"), list):
        raise ExtractionReplyError("The reply is not an object with a dishes list")
    dishes: list[ExtractedDish] = []
    for raw in data["dishes"]:
        dish = _dish(raw)
        if dish is not None:
            dishes.append(dish)
        if len(dishes) == EXTRACTED_MAX_DISHES:
            break
    try:
        return DishExtractionResponse(
            dishes=dishes,
            would_return=_reaction(data.get("would_return")),
            notes=clean_model_text(data.get("notes"), EXTRACTED_NOTES_MAX_LENGTH),
        )
    except ValidationError as exc:
        raise ExtractionReplyError("The cleaned reply does not fit its schema") from exc
