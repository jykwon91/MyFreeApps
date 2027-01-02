"""What the 429 says when today's AI calls are spent.

The ``code`` lets the website and the phone tell it from the hourly throttle (whose 429 carries a plain
string); ``api-client/src/constants/dailyLimit.ts`` holds the same code and message.
"""
from typing import Final

DAILY_CAP_REACHED_CODE: Final = "daily_cap_reached"
DAILY_CAP_REACHED_MESSAGE: Final = "Today's limit is used up; it resets at midnight UTC."
DAILY_CAP_REACHED_DETAIL: Final = {"code": DAILY_CAP_REACHED_CODE, "message": DAILY_CAP_REACHED_MESSAGE}
