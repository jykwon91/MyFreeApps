"""How a client error reached the reporter."""
from enum import StrEnum


class ClientErrorKind(StrEnum):
    # Killed the app. A phone keeps it and sends it on the next launch.
    FATAL = "fatal"
    # Reached the global handler without killing the app.
    UNCAUGHT = "uncaught"
    UNHANDLED_REJECTION = "unhandled_rejection"
    # Caught by the app and reported on purpose, such as a captcha error code.
    HANDLED = "handled"
