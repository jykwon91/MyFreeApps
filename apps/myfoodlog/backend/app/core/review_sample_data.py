"""Neutral sample data for a review account: one made-up cafe, one visit, one dish.

Fixed client ids, so running ``create-review-user`` again adds nothing. The place is a ``manual`` one (no
OpenStreetMap element), placed in the middle of a park rather than at any real address.
"""
import uuid
from typing import Final

REVIEW_PLACE_CLIENT_ID: Final = uuid.UUID("5d1a0c7e-f001-4b6f-9a10-7e3c2f1b0001")
REVIEW_VISIT_CLIENT_ID: Final = uuid.UUID("5d1a0c7e-f002-4b6f-9a10-7e3c2f1b0002")
REVIEW_DISH_CLIENT_ID: Final = uuid.UUID("5d1a0c7e-f003-4b6f-9a10-7e3c2f1b0003")

REVIEW_PLACE_NAME: Final = "Sample Cafe"
REVIEW_PLACE_LAT: Final = 40.7829
REVIEW_PLACE_LNG: Final = -73.9654
REVIEW_VISIT_NOTES: Final = "Sample visit: a quiet corner and good coffee."
REVIEW_DISH_NAME: Final = "Sample pancakes"
