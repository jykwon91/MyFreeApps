"""The neutral name a property goes by when its own name is not safe to send."""
import uuid
from collections.abc import Iterable

from app.models.properties.property import Property

PROPERTY_LABEL = "Property {number}"


def stable_order(properties: Iterable[Property]) -> list[Property]:
    """By id, so "Property 1" is the same property on every run (the database returns them unordered)."""
    return sorted(properties, key=lambda prop: str(prop.id))


def property_labels(properties: Iterable[Property]) -> dict[uuid.UUID, str]:
    """``Property N`` for each property, N counting from 1 in id order."""
    return {
        prop.id: PROPERTY_LABEL.format(number=number)
        for number, prop in enumerate(stable_order(properties), start=1)
    }
