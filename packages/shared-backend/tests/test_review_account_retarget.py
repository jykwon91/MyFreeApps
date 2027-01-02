"""``retarget_user_foreign_key`` points the marker at an app's own user table, once, and keeps the cascade."""
from sqlalchemy import ForeignKeyConstraint

from platform_shared.db.models.review_account import ReviewAccount, retarget_user_foreign_key


def test_the_foreign_key_follows_the_named_user_table() -> None:
    table = ReviewAccount.__table__
    try:
        retarget_user_foreign_key("people")
        foreign_keys = list(table.c.user_id.foreign_keys)
        assert [fk.target_fullname for fk in foreign_keys] == ["people.id"]
        assert [fk.target_fullname for fk in table.foreign_keys] == ["people.id"]
        assert foreign_keys[0].ondelete == "CASCADE"
        assert len([c for c in table.constraints if isinstance(c, ForeignKeyConstraint)]) == 1
    finally:
        retarget_user_foreign_key("user")
    assert [fk.target_fullname for fk in table.c.user_id.foreign_keys] == ["user.id"]
    assert [fk.target_fullname for fk in table.foreign_keys] == ["user.id"]
