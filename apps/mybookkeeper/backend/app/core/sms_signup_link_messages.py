"""The landlord's email when a tenant's yes through their link changed the number on file."""
from typing import Final

PHONE_CHANGED_SUBJECT_TEMPLATE: Final = "{tenant}'s phone number was updated"
PHONE_CHANGED_BODY_TEMPLATE: Final = (
    "{tenant} signed up for rent reminder texts through the link you sent them, "
    "with a different number from the one on their record, so their record now "
    "has the new number. Old number: {old}. New number: {new}. If that looks "
    "wrong, change it on the tenant's page."
)
NO_PREVIOUS_NUMBER: Final = "none on file"
UNNAMED_TENANT: Final = "Your tenant"
