"""What MyJobHunter tells the user when a daily AI cap refuses a call."""

AI_DISABLED_MESSAGE = "AI features are temporarily off."


def ai_user_limit_message(reset_in: str) -> str:
    return f"You've reached today's limit for AI features. It resets in {reset_in} (midnight UTC)."


def ai_capacity_message(reset_in: str) -> str:
    return f"AI features are at capacity for today. Try again in {reset_in} (midnight UTC)."

AI_NOT_ENABLED_MESSAGE = "AI features are in private testing."
AI_PARSING_NOT_ENABLED_MESSAGE = "AI parsing is not enabled yet."
