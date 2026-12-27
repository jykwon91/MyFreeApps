from __future__ import annotations

import uuid

from pydantic import BaseModel


class UploadUrlResponse(BaseModel):
    lineup_id: uuid.UUID
    stand_upload_url: str
    aim_upload_url: str
    stand_object_key: str
    aim_object_key: str
