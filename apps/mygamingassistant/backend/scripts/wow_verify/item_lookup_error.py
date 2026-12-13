"""Blizzard's item API couldn't answer."""
from app.services.wow.blizzard.blizzard_api_error import BlizzardApiError


class ItemLookupError(BlizzardApiError):
    pass
