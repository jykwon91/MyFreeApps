"""``difference_key`` names the column, index or constraint of each shape alembic reports."""
from __future__ import annotations

import pytest
from sqlalchemy import Column, ForeignKeyConstraint, Index, Integer, MetaData, String, Table, UniqueConstraint

from platform_shared.testing.model_migration_difference import difference_key

_METADATA = MetaData()
_PARENT = Table("parent", _METADATA, Column("id", Integer, primary_key=True))
_CHILD = Table(
    "child",
    _METADATA,
    Column("id", Integer, primary_key=True),
    Column("parent_id", Integer),
    Column("email", String(20)),
    Column("tag", String(20)),
    ForeignKeyConstraint(["parent_id"], ["parent.id"], name="fk_child_parent"),
    UniqueConstraint("email", "tag"),
)
_NAMED_INDEX = Index("ix_child_email", _CHILD.c.email)
_UNNAMED_FK = ForeignKeyConstraint(["parent_id"], ["parent.id"])
_CHILD.append_constraint(_UNNAMED_FK)
_UNNAMED_UNIQUE = next(c for c in _CHILD.constraints if isinstance(c, UniqueConstraint))

_CASES = [
    pytest.param(("add_table", _CHILD), ("add_table", "child", None), id="add_table"),
    pytest.param(("remove_table", _CHILD), ("remove_table", "child", None), id="remove_table"),
    pytest.param(("add_column", None, "child", _CHILD.c.email), ("add_column", "child", "email"), id="add_column"),
    pytest.param(("remove_column", None, "child", _CHILD.c.tag), ("remove_column", "child", "tag"), id="remove_column"),
    pytest.param(
        ("modify_type", None, "child", "email", {}, None, String(10), String(20)),
        ("modify_type", "child", "email"),
        id="modify_type",
    ),
    pytest.param(
        ("modify_nullable", None, "child", "tag", {}, True, True, False),
        ("modify_nullable", "child", "tag"),
        id="modify_nullable",
    ),
    pytest.param(("add_index", _NAMED_INDEX), ("add_index", "child", "ix_child_email"), id="named-index"),
    pytest.param(("remove_index", _NAMED_INDEX), ("remove_index", "child", "ix_child_email"), id="remove-index"),
    pytest.param(
        ("add_constraint", _UNNAMED_UNIQUE), ("add_constraint", "child", "(email, tag)"), id="unnamed-unique"
    ),
    pytest.param(
        ("add_fk", next(fk for fk in _CHILD.foreign_key_constraints if fk.name == "fk_child_parent")),
        ("add_fk", "child", "fk_child_parent"),
        id="named-fk",
    ),
    pytest.param(("add_fk", _UNNAMED_FK), ("add_fk", "child", "(parent_id)"), id="unnamed-fk"),
]


@pytest.mark.parametrize(("operation", "expected"), _CASES)
def test_difference_key_names_the_changed_object(operation: tuple, expected: tuple) -> None:
    assert difference_key(operation) == expected
