"""Who deleted an account, as the ``ACCOUNT_DELETED`` auth event's ``by`` records it."""


class AccountDeletedBy:
    SELF = "self"
    ADMIN = "admin"
    # An operator on the server console (an app's CLI), with no signed-in actor.
    OPERATOR_CLI = "operator_cli"
