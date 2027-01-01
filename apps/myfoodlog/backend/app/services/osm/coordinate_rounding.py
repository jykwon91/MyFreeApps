"""Coordinates are rounded before they leave the server: the lookup needs a neighbourhood, not a doorstep."""
from app.core.food_log_constants import COORDINATE_DECIMALS


def rounded(value: float) -> float:
    return round(value, COORDINATE_DECIMALS)
