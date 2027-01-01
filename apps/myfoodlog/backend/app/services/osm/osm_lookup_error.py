"""An OpenStreetMap lookup failed. ``code`` is the only detail logged: never coordinates or place names."""


class OsmLookupError(Exception):
    def __init__(self, service: str, code: str) -> None:
        super().__init__(f"{service}:{code}")
        self.service = service
        self.code = code
