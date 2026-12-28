"""What MyJobHunter tells the user when a daily AI cap refuses a call."""

AI_DISABLED_MESSAGE = "AI features are temporarily off."


def ai_user_limit_message(reset_in: str) -> str:
    return f"You've reached today's limit for AI features. It resets in {reset_in} (midnight UTC)."


def ai_capacity_message(reset_in: str) -> str:
    return f"AI features are at capacity for today. Try again in {reset_in} (midnight UTC)."

AI_NOT_ENABLED_MESSAGE = "AI features are in private testing."
AI_PARSING_NOT_ENABLED_MESSAGE = "AI parsing is not enabled yet."
# Stored on the job, so it names no relative time that would be wrong an hour later.
# Stored on a job a mid-job ceiling hit stopped, so it names no relative time.
AI_CAPACITY_STORED_MESSAGE = "AI features reached today's capacity. Try again after the daily reset (midnight UTC)."
AI_PARSING_DEFERRED_MESSAGE = "Today's AI limit is used up. Upload it again after the daily reset (midnight UTC)."
# The kill switch: nothing resets it, so the message does not tell the user to wait for midnight.
AI_PARSING_SWITCHED_OFF_MESSAGE = "AI parsing is switched off right now."
