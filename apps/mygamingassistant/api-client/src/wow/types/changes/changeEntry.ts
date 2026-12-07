import type { WowClassId } from "../../data/classes";
import type { ChangeCategory } from "./changeCategory";
import type { ChangeKind } from "./changeKind";
import type { ChangeRow } from "./changeRow";
import type { WowIcon } from "../icons/wowIcon";
import type { ProvenanceTag } from "../provenance/provenanceTag";

/** A feed row decoded for the page. */
export interface ChangeEntry {
  key: string;
  category: ChangeCategory;
  kind: ChangeKind;
  name: string;
  summary: string;
  rows: readonly ChangeRow[];
  /** The classes it's for; empty = not class-specific. */
  classes: readonly WowClassId[];
  /** An item's page, so its name can show the item tooltip; null otherwise. */
  itemId: number | null;
  /** Our own page for it; null when there's none. */
  href: string | null;
  icon: WowIcon | null;
  /** The item whose icon this row draws, when its icon is an item's (the phone looks the picture up as it draws); else null. */
  iconItemId: number | null;
  /** Where the Forever side comes from. */
  provenance: ProvenanceTag;
  since: string | null;
  /** Name + summary, normalised for the search box. */
  searchText: string;
}
