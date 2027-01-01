"""Raised when Claude's reply parses as JSON but isn't a usable categorization."""
from app.core.categorizer_error_code import CategorizerErrorCode


class CategorizerReplyError(ValueError):
    def __init__(self, code: CategorizerErrorCode) -> None:
        super().__init__(f"Unusable categorizer reply: {code}")
        self.code = code
