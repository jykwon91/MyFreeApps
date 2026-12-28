"""Check Claude's parsed JSON against the reply shape and the owner's own lists."""
import uuid
from collections.abc import Collection

from pydantic import ValidationError

from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.categorizer_reply_error import CategorizerReplyError
from app.schemas.quick_list.categorizer_reply import CategorizerReply


def parse_reply(data: object, allowed_list_ids: Collection[uuid.UUID]) -> CategorizerReply:
    """The reply, or ``CategorizerReplyError`` when it's malformed or names a list the owner hasn't got."""
    try:
        reply = CategorizerReply.model_validate(data)
    except ValidationError as exc:
        raise CategorizerReplyError(CategorizerErrorCode.UNPARSEABLE_REPLY) from exc
    if reply.list_id not in allowed_list_ids:
        raise CategorizerReplyError(CategorizerErrorCode.UNKNOWN_LIST)
    return reply
