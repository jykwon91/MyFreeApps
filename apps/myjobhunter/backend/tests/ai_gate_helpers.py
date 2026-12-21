"""A pre-Claude gate that lets everything through, for tests that exercise the services directly."""


async def allowed() -> None:
    return None
