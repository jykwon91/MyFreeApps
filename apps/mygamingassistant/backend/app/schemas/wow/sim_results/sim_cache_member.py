"""The cache keys stored for one member."""
from pydantic import BaseModel


class SimCacheMember(BaseModel):
    slug: str
    baseline_key: str
    result_keys: list[str]
