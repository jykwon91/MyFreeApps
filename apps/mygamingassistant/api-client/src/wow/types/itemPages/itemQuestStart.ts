import type { InstanceInfo } from "./instanceInfo";
import type { ItemQuestStartKind } from "./itemQuestStartKind";
import type { MobSpot } from "../recipeSources";

/** How a quest starts when no giver of it stands on the World Map. */
export interface ItemQuestStart {
  kind: ItemQuestStartKind;
  /** The giver, or the item that starts it; "" when the data names neither. */
  name: string;
  /** The mob that drops the item, the quest that gives it, or the world event; "" when none. */
  via: string;
  /** The dungeon or raid the giver stands in, or the item drops in. */
  instance: InstanceInfo | null;
  /** The zone the quest log files it under; "" when none. */
  area: string;
  /** Where the mob that drops the item is. */
  spot: MobSpot | null;
}
