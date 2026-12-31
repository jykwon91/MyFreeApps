"""A file the export could not include, and why (a storage error code, or ``timeout``)."""
from dataclasses import dataclass


@dataclass(frozen=True)
class MissingExportFile:
    path: str
    reason: str
