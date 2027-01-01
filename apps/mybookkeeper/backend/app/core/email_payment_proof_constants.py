"""Values stored on ``email_payment_proofs``, and the column lengths they are cut to."""
from typing import Final

from platform_shared.core.sql_in_list import sql_in_list

from app.core.tags import TRANSACTION_TYPE_EXPENSE, TRANSACTION_TYPE_INCOME, TRANSACTION_TYPE_TRANSFER
PROOF_KIND_BILL: Final = "bill"
PROOF_KIND_PAYMENT: Final = "payment"
PROOF_KINDS_SQL: Final = f"('{PROOF_KIND_BILL}', '{PROOF_KIND_PAYMENT}')"

# The same vocabulary as transactions.transaction_type.
PROOF_DIRECTIONS_SQL: Final = sql_in_list(
    (TRANSACTION_TYPE_INCOME, TRANSACTION_TYPE_EXPENSE, TRANSACTION_TYPE_TRANSFER),
)

PROOF_TEXT_MAX_LENGTH: Final = 255
