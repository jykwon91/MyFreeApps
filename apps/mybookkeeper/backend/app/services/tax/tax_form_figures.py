"""The figures a property has on tax forms."""
from dataclasses import dataclass


@dataclass(frozen=True)
class TaxFormFigures:
    # Every one of them goes away at a recompute if the records behind it were moved or removed.
    recompute_clears: bool
