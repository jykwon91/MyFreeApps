import type { InstanceInfo } from "./instanceInfo";
import type { InstanceMobKind } from "./instanceMobKind";

/** A mob inside a dungeon or raid that drops the item. */
export interface InstanceDrop {
  name: string;
  minLevel: number;
  maxLevel: number;
  /** Percent per kill (Classic). */
  chance: number;
  kind: InstanceMobKind;
  instance: InstanceInfo;
}
