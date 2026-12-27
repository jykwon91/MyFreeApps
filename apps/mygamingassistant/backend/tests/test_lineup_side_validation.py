"""The lineup request bodies share one `side` rule: side_a, side_b or any."""
import uuid

import pytest
from pydantic import ValidationError

from app.schemas.game.lineup_accept_body import LineupAcceptBody
from app.schemas.game.lineup_create import LineupCreate
from app.schemas.game.lineup_patch import LineupPatch


def _create(side: str) -> LineupCreate:
    return LineupCreate(
        game_id=uuid.uuid4(),
        map_id=uuid.uuid4(),
        target_zone_id=uuid.uuid4(),
        stand_zone_id=uuid.uuid4(),
        side=side,
        utility_type_id=uuid.uuid4(),
        title="A smoke",
    )


@pytest.mark.parametrize("side", ["side_a", "side_b", "any"])
def test_every_body_accepts_a_known_side(side: str) -> None:
    assert _create(side).side == side
    assert LineupPatch(side=side).side == side
    assert LineupAcceptBody(side=side).side == side


@pytest.mark.parametrize("build", [_create, lambda s: LineupPatch(side=s), lambda s: LineupAcceptBody(side=s)])
def test_every_body_rejects_an_unknown_side(build) -> None:
    with pytest.raises(ValidationError, match="side must be side_a, side_b, or any"):
        build("left")


def test_the_optional_bodies_leave_side_unset() -> None:
    assert LineupPatch().side is None
    assert LineupAcceptBody().side is None
