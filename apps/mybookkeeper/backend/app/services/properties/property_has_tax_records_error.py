"""A property that is on the tax forms was asked to be deleted — HTTP 409."""


class PropertyHasTaxRecordsError(Exception):
    def __init__(self, transaction_count: int, recompute_clears: bool = False) -> None:
        super().__init__(f"Property has tax records ({transaction_count} transaction(s))")
        self.transaction_count = transaction_count
        self.recompute_clears = recompute_clears
