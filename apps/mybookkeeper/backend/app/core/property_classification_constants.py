"""Groupings of property classifications."""
from app.models.properties.property_classification import PropertyClassification

# Homes the owner lives in or keeps for their own use: not rentals, so only what
# Schedule A allows (mortgage interest, property taxes) is deductible.
PERSONAL_HOME_CLASSIFICATIONS = frozenset({
    PropertyClassification.PRIMARY_RESIDENCE,
    PropertyClassification.SECOND_HOME,
})
