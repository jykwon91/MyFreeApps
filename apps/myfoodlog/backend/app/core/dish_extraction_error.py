"""A dish extraction that did not produce a result; ``code`` says why (never the transcript or the reply)."""
from app.core.extraction_error_code import ExtractionErrorCode


class DishExtractionError(Exception):
    def __init__(self, code: ExtractionErrorCode) -> None:
        super().__init__(code.value)
        self.code = code
