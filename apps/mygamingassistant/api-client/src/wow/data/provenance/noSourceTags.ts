import foreverTableCheck from "./foreverTableCheck.json";
import { PROVENANCE_DETAIL } from "./provenanceLabels";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

type DetailedTag = ProvenanceTag & { detail: string };

/**
 * The Forever client tables each "No Forever source" tag stands on. A test (`wowHonestSourceLabels`) fails when one is
 * not in `foreverTableCheck.json`'s `tablesNotFound`, so a tag can't claim an absence nobody looked for.
 */
export const NO_SOURCE_TABLES = {
  loot: ["JournalEncounter", "JournalEncounterItem", "JournalInstance"],
  vendor: ["Vendor", "NPCVendor"],
  trainers: ["TrainerAbility"],
} as const;

function noSourceTag(tables: readonly string[], extra?: string): DetailedTag {
  const checked = `Forever's game files (build ${foreverTableCheck.build}, checked ${foreverTableCheck.checkedOn}) have no ${tables.join(" or ")} table. Blizzard's Game Data API hasn't been checked.`;
  return { provenance: PROVENANCE.noSource, detail: extra ? `${extra} ${checked}` : checked };
}

/** A kind of fact's own words in front of a shared tag's evidence line. */
export function withNote(tag: DetailedTag, note: string): DetailedTag {
  return { ...tag, detail: `${note} ${tag.detail}` };
}

/** Who drops an item and how often, for dungeon and raid bosses: the Journal tables only ever held boss loot. */
export const NO_SOURCE_LOOT_TAG: DetailedTag = noSourceTag(NO_SOURCE_TABLES.loot);

/** Who sells an item. */
export const NO_SOURCE_VENDOR_TAG: DetailedTag = noSourceTag(NO_SOURCE_TABLES.vendor);

/** Who teaches a profession rank: every Classic trainer for your faction. */
export const NO_SOURCE_TRAINERS_TAG: DetailedTag = noSourceTag(NO_SOURCE_TABLES.trainers, PROVENANCE_DETAIL.classicTrainers);
