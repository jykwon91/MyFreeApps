"""One equipped item, reduced to what the sim needs."""
from pydantic import BaseModel


class SimItem(BaseModel):
    # Blizzard's slot type: HEAD, FINGER_1, MAIN_HAND, RANGED…
    slot: str
    item_id: int
    name: str
    inventory_type: str
    enchantments: list[str]
    # None = not known (a sheet stored before this was read).
    permanently_enchanted: bool | None
