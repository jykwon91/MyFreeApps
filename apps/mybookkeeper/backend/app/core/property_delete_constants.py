"""Why a property can't be deleted."""

# The clients match on this to offer Deactivate (api-client/src/constants/propertyDelete.ts).
PROPERTY_HAS_TAX_RECORDS_CODE = "property_has_tax_records"

PROPERTY_HAS_TAX_RECORDS_MESSAGE = (
    "This property has transactions or figures on a tax form, so it can't be deleted: they would "
    "come off your tax forms. Deactivate it instead."
)
