"""The models and the migrated database have the same CHECK constraints, each with the same condition.

Alembic's autogenerate comparison ignores what a CHECK says, so a value added to a model's list with no
migration (or the reverse) passes every other test. Reads the database CI migrates with alembic upgrade head.
A CHECK only the database has is a failure too, unless it is listed here with the reason it can't be on a model.
"""
from platform_shared.testing.check_constraint_drift import assert_checks_match_database
from platform_shared.testing.migrated_database import migrated_database_url
from platform_shared.testing.model_loading import load_all_models

import app.models
from app.db.base import Base

_SENDING_ACCOUNT_REASON = (
    "tests create rows from before sender_gmail_address existed (status 'sending', no address), which the CHECK "
    "refuses; see alembic/versions/sendclaimacct261106_add_send_claim_gmail_address.py"
)
_DATABASE_ONLY_CHECKS = {
    ("inquiry_reply_sends", "chk_inquiry_reply_send_sending_account"): _SENDING_ACCOUNT_REASON,
    ("pending_rent_receipts", "chk_pending_rent_receipt_sending_account"): _SENDING_ACCOUNT_REASON,
}


def test_model_checks_match_the_migrated_database() -> None:
    load_all_models(app.models)
    assert_checks_match_database(
        Base.metadata, migrated_database_url("MBK_TEST_POSTGRES_URL"), database_only=_DATABASE_ONLY_CHECKS
    )
