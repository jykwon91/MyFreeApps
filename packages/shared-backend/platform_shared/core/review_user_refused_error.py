"""A review-account command was pointed at the operator or another superuser."""


class ReviewUserRefusedError(Exception):
    pass
