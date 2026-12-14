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
    # The armory's "35 Armor" line; None when the item has none.
    armor: str | None
    # The armory's stat lines ("+8 Intellect", "+22 Shadow Damage"): what this copy has, a random suffix's included.
    stats: list[str]
