import foreverTableCheck from "./foreverTableCheck.json";
import { PROVENANCE_DETAIL } from "./provenanceLabels";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

type DetailedTag = ProvenanceTag & { detail: string };

/**
 * A "No Forever source" tag for a kind of fact. It may only name tables that `scripts.wow_provenance.table_check`
 * asked wago.tools for and found missing on the Forever build (`foreverTableCheck.json`), so a tag can't claim an
 * absence nobody looked for. Loading this file fails when one names a table that is there or was never asked about.
 */
function noSourceTag(tables: readonly string[], extra?: string): DetailedTag {
  const unproven = tables.filter((table) => !foreverTableCheck.tablesNotFound.includes(table));
  if (unproven.length > 0) throw new Error(`No Forever source needs a table checked and missing: ${unproven.join(", ")}`);
  const checked = `Forever's game files (build ${foreverTableCheck.build}, checked ${foreverTableCheck.checkedOn}) have no ${tables.join(" or ")} table. Blizzard's Game Data API hasn't been checked.`;
  return { provenance: PROVENANCE.noSource, detail: extra ? `${extra} ${checked}` : checked };
}

/** A kind of fact's own words in front of a shared tag's evidence line. */
export function withNote(tag: DetailedTag, note: string): DetailedTag {
  return { ...tag, detail: `${note} ${tag.detail}` };
}

/** Who drops an item and how often: bosses, mobs, containers. */
export const NO_SOURCE_LOOT_TAG: DetailedTag = noSourceTag(["JournalEncounter", "JournalEncounterItem", "JournalInstance"]);

/** Who sells an item. */
export const NO_SOURCE_VENDOR_TAG: DetailedTag = noSourceTag(["Vendor", "NPCVendor"]);

/** Who teaches a profession rank: every Classic trainer for your faction. */
export const NO_SOURCE_TRAINERS_TAG: DetailedTag = noSourceTag(["TrainerAbility"], PROVENANCE_DETAIL.classicTrainers);
