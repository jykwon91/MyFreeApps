"""Ask for a Link token. With ``item_id`` Link opens in update mode to
reconnect that connection; without, it connects a new bank. ``add_investments``
(with ``item_id``) opens update mode to allow investment holdings on it.
``platform`` says where Link runs, so an OAuth bank can find its way back."""
from __future__ import annotations

import uuid

from pydantic import BaseModel, model_validator

from app.core.plaid_link_platform import PlaidLinkPlatform


class PlaidLinkTokenRequest(BaseModel):
    item_id: uuid.UUID | None = None
    add_investments: bool = False
    platform: PlaidLinkPlatform = "web"

    @model_validator(mode="after")
    def _investments_need_an_item(self) -> PlaidLinkTokenRequest:
        if self.add_investments and self.item_id is None:
            raise ValueError("add_investments needs the item_id of the connection to add them to")
        return self
