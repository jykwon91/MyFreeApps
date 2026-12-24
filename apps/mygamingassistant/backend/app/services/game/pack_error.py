"""The lineup pack import's failure (lineup_importer, source_pack_mapper)."""


class PackError(Exception):
    """The pack is unusable: wrong version, an unseeded slug, or a stale shape.

    Raised (not logged-and-skipped) so a bad pack aborts the whole import
    transaction; partial libraries are worse than a clear failure the operator
    can act on (run ``load-fixtures``, rebuild the pack, etc.).
    """
