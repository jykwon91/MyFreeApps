"""A visit as the lists show it: the visit, its place's name, its dishes and its photos, in one response."""
from app.schemas.food_log.dish_response import DishResponse
from app.schemas.food_log.media_response import MediaResponse
from app.schemas.food_log.visit_response import VisitResponse


class VisitCardResponse(VisitResponse):
    place_name: str
    dishes: list[DishResponse]
    media: list[MediaResponse]
