"""The body of ``POST /errors``. Unknown fields, unknown tag keys and anything over a cap are refused.

The caps here count characters. What is stored is cut to the same number of
UTF-8 bytes after scrubbing (``client_error_report_service.prepare_report``).
"""
from __future__ import annotations

from typing import Annotated

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_APP_VERSION_MAX_LENGTH,
    CLIENT_ERROR_APP_VERSION_PATTERN,
    CLIENT_ERROR_CODE_MAX_LENGTH,
    CLIENT_ERROR_CODE_PATTERN,
    CLIENT_ERROR_MESSAGE_MAX_LENGTH,
    CLIENT_ERROR_SCREEN_MAX_LENGTH,
    CLIENT_ERROR_SCREEN_PATTERN,
    CLIENT_ERROR_STACK_MAX_LENGTH,
    CLIENT_ERROR_TAG_KEYS,
    CLIENT_ERROR_TAG_VALUE_MAX_LENGTH,
)
from platform_shared.core.client_error_kind import ClientErrorKind
from platform_shared.core.client_error_platform import ClientErrorPlatform
from platform_shared.core.replace_lone_surrogates import replace_lone_surrogates_in

TagValue = Annotated[str, StringConstraints(min_length=1, max_length=CLIENT_ERROR_TAG_VALUE_MAX_LENGTH)]


class ClientErrorReportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    platform: ClientErrorPlatform
    kind: ClientErrorKind
    message: str = Field(min_length=1, max_length=CLIENT_ERROR_MESSAGE_MAX_LENGTH)
    stack: str | None = Field(default=None, max_length=CLIENT_ERROR_STACK_MAX_LENGTH)
    app_version: str | None = Field(
        default=None,
        min_length=1,
        max_length=CLIENT_ERROR_APP_VERSION_MAX_LENGTH,
        pattern=CLIENT_ERROR_APP_VERSION_PATTERN,
    )
    # A route pattern ("/invite/:token"), never the address, which can carry a token.
    screen: str | None = Field(
        default=None,
        min_length=1,
        max_length=CLIENT_ERROR_SCREEN_MAX_LENGTH,
        pattern=CLIENT_ERROR_SCREEN_PATTERN,
    )
    error_code: str | None = Field(
        default=None,
        min_length=1,
        max_length=CLIENT_ERROR_CODE_MAX_LENGTH,
        pattern=CLIENT_ERROR_CODE_PATTERN,
    )
    tags: dict[str, TagValue] = Field(default_factory=dict)
    occurred_at: AwareDatetime | None = None

    @model_validator(mode="before")
    @classmethod
    def _encodable_text(cls, data: object) -> object:
        """Lone surrogates replaced first: a report is kept with a ``?`` in them, not refused (``string_unicode``).

        A JavaScript string cut mid-emoji ends in one, and the report is worth more than the character.
        """
        return replace_lone_surrogates_in(data)

    @field_validator("tags")
    @classmethod
    def _only_allowed_tag_keys(cls, tags: dict[str, str]) -> dict[str, str]:
        unknown = sorted(set(tags) - CLIENT_ERROR_TAG_KEYS)
        if unknown:
            raise ValueError(f"unknown tag keys: {', '.join(unknown)}")
        return tags

