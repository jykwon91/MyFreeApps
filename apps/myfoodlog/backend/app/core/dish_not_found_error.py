"""The user has no dish with that id."""


class DishNotFoundError(LookupError):
    pass
