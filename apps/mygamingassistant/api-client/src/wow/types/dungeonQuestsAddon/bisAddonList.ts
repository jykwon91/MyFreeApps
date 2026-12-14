import type { SharedBisList } from "../bisLists/sharedBisList";
import type { BisAddonItem } from "./bisAddonItem";

/** A saved list packed for the addon: its filled rows in character-sheet order. */
export interface BisAddonList extends Pick<SharedBisList, "name" | "classId" | "specId" | "phase"> {
  items: readonly BisAddonItem[];
}
