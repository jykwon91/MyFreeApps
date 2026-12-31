"""The daily-capped actions of MyFoodLog, one ``daily_usage_counters`` bucket each per user."""
from enum import StrEnum


class UsageBucket(StrEnum):
    # An OpenStreetMap lookup (nearby or typed search).
    PLACES = "places"
    # A dish-extraction call to Claude.
    EXTRACT = "extract"
