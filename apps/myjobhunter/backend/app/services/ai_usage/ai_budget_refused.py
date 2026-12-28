class AiBudgetRefused(Exception):
    """A Claude call was handed no budget, or one that does not cover it: a bug, never a user error.

    Raised by ``ai_budget_check.check_budget`` before anything is sent, so a path that forgot its
    guard spends nothing; it surfaces as a 500 and an ERROR log.
    """
