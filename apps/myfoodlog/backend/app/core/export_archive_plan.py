"""What a zip export holds, read from the database before any photo is fetched."""
from dataclasses import dataclass

from app.core.export_photo import ExportPhoto


@dataclass(frozen=True)
class ExportArchivePlan:
    export_json: str
    photos: list[ExportPhoto]
