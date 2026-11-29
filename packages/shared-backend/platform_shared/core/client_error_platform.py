"""Where a client error report came from."""
from enum import StrEnum


class ClientErrorPlatform(StrEnum):
    IOS = "ios"
    ANDROID = "android"
    WEB = "web"
