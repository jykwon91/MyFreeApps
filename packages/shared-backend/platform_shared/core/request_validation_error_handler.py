"""The 422 for a body that fails validation, made encodable when it quotes a lone surrogate."""
from __future__ import annotations

from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from starlette.requests import Request
from starlette.responses import JSONResponse

from platform_shared.core.replace_lone_surrogates import replace_lone_surrogates_in


async def request_validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """FastAPI's own 422, with every lone surrogate in the errors replaced first.

    JSON lets a body carry one (``"\\ud800"``), and the errors quote the input,
    the field names and the messages built from them. FastAPI's handler can't
    encode that, so a refused body ended in a 500 instead of a 422. The shape
    clients parse (``detail``: a list of ``loc``/``msg``/``type``/``input``)
    is FastAPI's: it still builds the response.

    Install it with ``app.add_exception_handler(RequestValidationError, request_validation_error_handler)``.
    """
    encodable = RequestValidationError(replace_lone_surrogates_in(exc.errors()), body=exc.body)
    return await request_validation_exception_handler(request, encodable)


__all__ = ["request_validation_error_handler"]
