"""The statement that locks a rule's targets, rendered for Postgres (SQLite ignores FOR UPDATE)."""
import uuid

from sqlalchemy.dialects import postgresql

from app.repositories.transactions.transaction_bulk_repo import retroactive_candidates_for_update_stmt


def _sql() -> str:
    return str(retroactive_candidates_for_update_stmt([uuid.uuid4()], uuid.uuid4()).compile(dialect=postgresql.dialect()))


def test_it_locks_in_id_order() -> None:
    sql = _sql()
    assert sql.rstrip().endswith("FOR UPDATE")
    assert "ORDER BY transactions.id" in sql


def test_it_keeps_only_rows_a_rule_may_rewrite() -> None:
    sql = _sql()
    assert "transactions.filed_by_person_at IS NULL" in sql
    assert "transactions.transaction_scope != " in sql
    assert "transactions.deleted_at IS NULL" in sql


def test_org_and_liveness_are_applied_once() -> None:
    sql = _sql()
    assert sql.count("transactions.organization_id =") == 1
    assert sql.count("transactions.deleted_at IS NULL") == 1


def test_it_reloads_rows_already_in_the_session() -> None:
    stmt = retroactive_candidates_for_update_stmt([uuid.uuid4()], uuid.uuid4())
    assert stmt.get_execution_options()["populate_existing"] is True
