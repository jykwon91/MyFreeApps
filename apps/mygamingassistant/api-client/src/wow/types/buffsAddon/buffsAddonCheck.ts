import type { WowSymbolName } from "../wowSymbolName";
import type { BuffsAddonCheckId } from "./buffsAddonCheckId";

/** One thing the MGA Buffs addon watches, as the download card lists it. */
export interface BuffsAddonCheck {
  readonly id: BuffsAddonCheckId;
  readonly icon: WowSymbolName;
  readonly title: string;
  readonly text: string;
}
