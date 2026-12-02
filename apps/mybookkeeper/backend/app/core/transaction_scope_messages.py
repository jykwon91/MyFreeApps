"""What the person is told when a transaction's scope rules out what they asked for."""
from typing import Final

PERSONAL_HAS_NO_PROPERTY: Final = (
    "Personal spending isn't filed under a property. Change it to rental or business to pick one."
)

PERSONAL_TAKES_NO_TENANT_LINK: Final = (
    "The row you're keeping is personal spending, which can't hold a tenant's rent payment. "
    "Change it to rental first, or keep the other one."
)
